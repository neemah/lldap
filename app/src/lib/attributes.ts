import type { AttributeSchemaFieldsFragment } from "@/gql/graphql";

export type AttributeSchema = AttributeSchemaFieldsFragment;

export interface AttributeValue {
  name: string;
  value: string[];
}

/** The values of a form, by attribute name. Single-valued attributes have at most one value. */
export type AttributeValues = Record<string, string[]>;

export type EntityKind = "user" | "group";

interface Description {
  /** The name to use in LDAP. */
  ldapName: string;
  aliases: string[];
}

const commonDescriptions: Record<string, Description> = {
  creation_date: {
    ldapName: "creationdate",
    aliases: ["creation_date", "createtimestamp"],
  },
  modified_date: {
    ldapName: "modifydate",
    aliases: ["modified_date", "modifytimestamp"],
  },
  uuid: { ldapName: "uuid", aliases: ["entryuuid"] },
};

const descriptions: Record<EntityKind, Record<string, Description>> = {
  user: {
    ...commonDescriptions,
    avatar: { ldapName: "avatar", aliases: ["jpegphoto"] },
    password_modified_date: {
      ldapName: "passwordmodifydate",
      aliases: ["password_modified_date", "pwdchangedtime"],
    },
    display_name: { ldapName: "displayname", aliases: ["display_name", "cn"] },
    first_name: { ldapName: "firstname", aliases: ["first_name", "givenname"] },
    last_name: { ldapName: "lastname", aliases: ["last_name", "sn"] },
    mail: { ldapName: "mail", aliases: ["email"] },
    user_id: { ldapName: "uid", aliases: ["user_id", "id"] },
  },
  group: {
    ...commonDescriptions,
    display_name: {
      ldapName: "displayname",
      aliases: ["display_name", "cn", "uid", "id"],
    },
    group_id: { ldapName: "groupid", aliases: ["group_id"] },
  },
};

export function describeAttribute(
  kind: EntityKind,
  attribute: Pick<AttributeSchema, "name" | "isHardcoded">,
): Description {
  const known = attribute.isHardcoded && descriptions[kind][attribute.name];
  return known || { ldapName: attribute.name, aliases: [] };
}

const labels: Record<string, string> = {
  mail: "Email",
  uuid: "UUID",
  group_id: "Group ID",
};

/** "first_name" -> "First name" */
export function attributeLabel(name: string): string {
  const label = labels[name];
  if (label) return label;
  const [first = "", ...rest] = name.replaceAll(/[_-]/g, " ");
  return first.toUpperCase() + rest.join("");
}

const formOrder = ["mail", "display_name", "first_name", "last_name", "avatar"];

/** Puts the well-known attributes first, in the order people expect them in a form. */
export function inFormOrder(
  schema: readonly AttributeSchema[],
): AttributeSchema[] {
  const position = ({ name, isHardcoded }: AttributeSchema) => {
    const index = isHardcoded ? formOrder.indexOf(name) : -1;
    return index === -1 ? formOrder.length : index;
  };
  return schema.toSorted((a, b) => position(a) - position(b));
}

export const typeLabels: Record<AttributeSchema["attributeType"], string> = {
  STRING: "String",
  INTEGER: "Integer",
  DATE_TIME: "Date and time",
  JPEG_PHOTO: "JPEG photo",
};

/** The characters of an attribute name that the server refuses. */
export function invalidNameCharacters(name: string): string[] {
  return [...new Set(name.match(/[^\p{Alphabetic}\p{N}-]/gu))];
}

export function attributeNameError(name: string): string | undefined {
  if (!name) return "Name is required";
  const invalid = invalidNameCharacters(name);
  return invalid.length > 0
    ? `Remove these characters: ${invalid.map((c) => (c === " " ? "space" : c)).join(" ")}`
    : undefined;
}

export function toValues(attributes: readonly AttributeValue[]): AttributeValues {
  return Object.fromEntries(attributes.map((a) => [a.name, a.value]));
}

const withoutBlanks = (values: string[] | undefined) =>
  (values ?? []).filter((value) => value !== "");

const sameValues = (a: string[], b: string[]) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

/** The attributes to send when creating a user or a group. */
export function filledAttributes(
  schema: readonly AttributeSchema[],
  values: AttributeValues,
): AttributeValue[] {
  return schema
    .map(({ name }) => ({ name, value: withoutBlanks(values[name]) }))
    .filter(({ value }) => value.length > 0);
}

/**
 * The changes to send when updating a user or a group, or null if there are none. Changed
 * attributes are removed, then inserted again if they still have a value.
 */
export function attributeChanges(
  schema: readonly AttributeSchema[],
  original: AttributeValues,
  values: AttributeValues,
): { removeAttributes: string[]; insertAttributes: AttributeValue[] } | null {
  const changed = schema
    .map(({ name }) => ({ name, value: withoutBlanks(values[name]) }))
    .filter(({ name, value }) => !sameValues(value, withoutBlanks(original[name])));
  if (changed.length === 0) return null;
  return {
    removeAttributes: changed.map(({ name }) => name),
    insertAttributes: changed.filter(({ value }) => value.length > 0),
  };
}

const MIN_INTEGER = -(2n ** 63n);
const MAX_INTEGER = 2n ** 63n - 1n;

function integerError(value: string): string | undefined {
  if (!/^[+-]?\d+$/.test(value)) return "Enter a whole number";
  const number = BigInt(value.replace("+", ""));
  return number < MIN_INTEGER || number > MAX_INTEGER
    ? "This number is too large"
    : undefined;
}

/** Returns the problems to fix, by attribute name. */
export function validateAttributes(
  schema: readonly AttributeSchema[],
  values: AttributeValues,
  required: readonly string[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { name, attributeType, isHardcoded } of schema) {
    const filled = withoutBlanks(values[name]);
    if (filled.length === 0) {
      if (required.includes(name)) {
        errors[name] = `${attributeLabel(name)} is required`;
      }
      continue;
    }
    if (attributeType === "INTEGER") {
      const error = filled.map(integerError).find(Boolean);
      if (error) errors[name] = error;
    }
    if (
      isHardcoded &&
      name === "mail" &&
      !filled.every((value) => /^[^\s@]+@[^\s@]+$/.test(value))
    ) {
      errors[name] = "Enter a valid email address";
    }
  }
  return errors;
}

/** RFC 3339 -> the value of a datetime-local input, in UTC. */
export function toDateTimeInput(rfc3339: string): string {
  const date = new Date(rfc3339);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 19);
}

/** The value of a datetime-local input, in UTC -> RFC 3339. */
export function fromDateTimeInput(value: string): string {
  if (!value) return "";
  // Browsers leave the seconds out when they are 0.
  return `${value.length === 16 ? `${value}:00` : value}Z`;
}

export function formatDateTime(rfc3339: string): string {
  const value = toDateTimeInput(rfc3339);
  return value ? `${value.replace("T", " ")} UTC` : "Invalid date";
}
