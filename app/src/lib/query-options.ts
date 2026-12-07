import { queryOptions } from "@tanstack/react-query";
import type { EntityKind } from "./attributes";
import { getSettings, graphql } from "./api";
import {
  GetGroup,
  GetGroupSchema,
  GetUser,
  GetUserSchema,
  GetUserSummary,
  ListGroups,
  ListUsers,
} from "./queries";

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: getSettings,
  staleTime: Infinity,
});

export const usersQuery = queryOptions({
  queryKey: ["users"],
  queryFn: () => graphql(ListUsers),
});

export const userQuery = (id: string) =>
  queryOptions({
    queryKey: ["user", id],
    queryFn: () => graphql(GetUser, { id }),
  });

export const userSummaryQuery = (id: string) =>
  queryOptions({
    queryKey: ["user", id, "summary"],
    queryFn: () => graphql(GetUserSummary, { id }),
  });

export const groupsQuery = queryOptions({
  queryKey: ["groups"],
  queryFn: () => graphql(ListGroups),
});

export const groupQuery = (id: number) =>
  queryOptions({
    queryKey: ["group", id],
    queryFn: () => graphql(GetGroup, { id }),
  });

export const schemaQuery = (kind: EntityKind) =>
  queryOptions({
    queryKey: ["schema", kind],
    queryFn: async () =>
      kind === "user"
        ? (await graphql(GetUserSchema)).schema.userSchema.attributes
        : (await graphql(GetGroupSchema)).schema.groupSchema.attributes,
  });
