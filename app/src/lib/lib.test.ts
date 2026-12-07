import { describe, expect, it } from "vitest";
import { initials } from "./format";
import { newPasswordErrors } from "./password";
import { paths } from "./paths";
import { searchRows, sortRows } from "./table";

describe("new password", () => {
  it("needs 8 characters and the same confirmation", () => {
    expect(newPasswordErrors("1234567", "1234567").password).toBeDefined();
    expect(newPasswordErrors("12345678", "12345679").confirmation).toBeDefined();
    expect(newPasswordErrors("12345678", "12345678")).toEqual({});
  });

  it("can be left empty only when it's optional", () => {
    expect(newPasswordErrors("", "", { optional: true })).toEqual({});
    expect(newPasswordErrors("", "").password).toBeDefined();
    expect(
      newPasswordErrors("", "12345678", { optional: true }).password,
    ).toBeDefined();
  });
});

describe("table", () => {
  it("sorts naturally, with the empty values last", () => {
    const rows = ["b10", "", "B2", "a"];
    const self = (row: string) => row;
    expect(sortRows(rows, self, "asc")).toEqual(["a", "B2", "b10", ""]);
    expect(sortRows(rows, self, "desc")).toEqual(["b10", "B2", "a", ""]);
  });

  it("finds the rows with every word, in any value", () => {
    const rows = [
      ["ada", "Ada Lovelace"],
      ["alan", "Alan Turing"],
    ];
    const self = (row: string[]) => row;
    expect(searchRows(rows, self, " LOVE  ada ")).toEqual([rows[0]]);
    expect(searchRows(rows, self, "ada turing")).toEqual([]);
    expect(searchRows(rows, self, " ")).toEqual(rows);
  });
});

it("escapes the user IDs in addresses", () => {
  expect(paths.user("a/b?c#d%")).toBe("/user/a%2Fb%3Fc%23d%25");
  expect(paths.password("é x")).toBe("/user/%C3%A9%20x/password");
});

it("makes initials", () => {
  expect(initials("Ada King Lovelace")).toBe("AL");
  expect(initials("admin")).toBe("A");
});
