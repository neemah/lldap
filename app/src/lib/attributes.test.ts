import { describe, expect, it } from "vitest";
import {
  attributeChanges,
  attributeLabel,
  attributeNameError,
  describeAttribute,
  filledAttributes,
  formatDateTime,
  fromDateTimeInput,
  inFormOrder,
  toDateTimeInput,
  validateAttributes,
  type AttributeSchema,
} from "./attributes";

const attribute = (
  name: string,
  options: Partial<AttributeSchema> = {},
): AttributeSchema => ({
  name,
  attributeType: "STRING",
  isList: false,
  isVisible: true,
  isEditable: true,
  isHardcoded: false,
  isReadonly: false,
  ...options,
});

const mail = attribute("mail", { isHardcoded: true });
const phones = attribute("phones", { isList: true });
const age = attribute("age", { attributeType: "INTEGER" });

describe("attributeChanges", () => {
  const original = { mail: ["a@b.c"], phones: ["1", "2"] };

  it("is null when nothing changed, whatever the blank values", () => {
    const values = { mail: ["a@b.c"], phones: ["1", "", "2"], age: [] };
    expect(attributeChanges([mail, phones, age], original, values)).toBeNull();
    // The email of a user who has none.
    expect(attributeChanges([mail], { mail: [""] }, { mail: [""] })).toBeNull();
  });

  it("only contains what changed", () => {
    const values = { ...original, phones: ["2", "1"], age: ["3"] };
    expect(attributeChanges([mail, phones, age], original, values)).toEqual({
      removeAttributes: ["phones", "age"],
      insertAttributes: [
        { name: "phones", value: ["2", "1"] },
        { name: "age", value: ["3"] },
      ],
    });
  });

  it("removes emptied attributes without inserting them", () => {
    const values = { ...original, phones: [""] };
    expect(attributeChanges([mail, phones], original, values)).toEqual({
      removeAttributes: ["phones"],
      insertAttributes: [],
    });
  });

  it("ignores the attributes that can't be edited", () => {
    const values = { ...original, phones: ["9"] };
    expect(attributeChanges([mail], original, values)).toBeNull();
  });
});

it("creates with the filled attributes only", () => {
  const values = { mail: ["a@b.c"], phones: ["", "1"], age: [""] };
  expect(filledAttributes([mail, phones, age], values)).toEqual([
    { name: "mail", value: ["a@b.c"] },
    { name: "phones", value: ["1"] },
  ]);
});

describe("validateAttributes", () => {
  const error = (schema: AttributeSchema, value: string[], required = [""]) =>
    validateAttributes([schema], { [schema.name]: value }, required)[
      schema.name
    ];

  it("checks the required attributes", () => {
    expect(error(mail, [], ["mail"])).toBe("Email is required");
    expect(error(mail, [""], ["mail"])).toBe("Email is required");
    expect(error(mail, [])).toBeUndefined();
  });

  it("checks the email", () => {
    expect(error(mail, ["nope"])).toBeDefined();
    expect(error(mail, ["root@localhost"])).toBeUndefined();
    expect(error(attribute("mail"), ["custom"])).toBeUndefined();
  });

  it.each(["0", "-42", "+7", "9223372036854775807", "-9223372036854775808"])(
    "accepts the integer %s",
    (value) => expect(error(age, [value])).toBeUndefined(),
  );

  it.each(["1.5", "x", "1e3", "9223372036854775808", "-9223372036854775809"])(
    "refuses the integer %s",
    (value) => expect(error(age, ["1", value])).toBeDefined(),
  );
});

describe("dates", () => {
  it("are edited in UTC", () => {
    expect(toDateTimeInput("2024-03-31T10:20:30+02:00")).toBe(
      "2024-03-31T08:20:30",
    );
    expect(fromDateTimeInput("2024-03-31T08:20:30")).toBe(
      "2024-03-31T08:20:30Z",
    );
  });

  it("accept inputs without seconds", () => {
    expect(fromDateTimeInput("2024-03-31T08:20")).toBe("2024-03-31T08:20:00Z");
  });

  it("can be empty or invalid", () => {
    expect(toDateTimeInput("")).toBe("");
    expect(fromDateTimeInput("")).toBe("");
    expect(formatDateTime("nope")).toBe("Invalid date");
  });
});

describe("names", () => {
  it("accepts letters, digits and dashes", () => {
    expect(attributeNameError("employee-number2")).toBeUndefined();
    expect(attributeNameError("")).toBe("Name is required");
    expect(attributeNameError("a_b c_")).toBe("Remove these characters: _ space");
  });

  it("makes labels", () => {
    expect(attributeLabel("first_name")).toBe("First name");
    expect(attributeLabel("employee-number")).toBe("Employee number");
    expect(attributeLabel("mail")).toBe("Email");
  });

  it("knows the LDAP names of the built-in attributes only", () => {
    const builtIn = attribute("first_name", { isHardcoded: true });
    expect(describeAttribute("user", builtIn).ldapName).toBe("firstname");
    expect(describeAttribute("group", builtIn).ldapName).toBe("first_name");
    expect(describeAttribute("user", attribute("first_name")).ldapName).toBe(
      "first_name",
    );
  });
});

it("puts the well-known attributes first", () => {
  const hardcoded = { isHardcoded: true };
  const names = inFormOrder([
    age,
    attribute("avatar", hardcoded),
    attribute("display_name", hardcoded),
    mail,
    phones,
  ]).map(({ name }) => name);
  expect(names).toEqual(["mail", "display_name", "avatar", "age", "phones"]);
});
