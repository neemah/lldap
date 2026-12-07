import { graphql } from "@/gql";

export const ListUsers = graphql(`
  query ListUsers {
    users {
      id
      email
      displayName
      firstName
      lastName
      creationDate
    }
  }
`);

export const GetUser = graphql(`
  query GetUser($id: String!) {
    user(userId: $id) {
      id
      displayName
      avatar
      creationDate
      uuid
      groups {
        id
        displayName
      }
      attributes {
        name
        value
      }
    }
    schema {
      userSchema {
        attributes {
          ...AttributeSchemaFields
        }
      }
    }
  }
`);

export const GetUserSummary = graphql(`
  query GetUserSummary($id: String!) {
    user(userId: $id) {
      id
      displayName
      avatar
      groups {
        displayName
      }
    }
  }
`);

export const CreateUser = graphql(`
  mutation CreateUser($user: CreateUserInput!) {
    createUser(user: $user) {
      id
    }
  }
`);

export const UpdateUser = graphql(`
  mutation UpdateUser($user: UpdateUserInput!) {
    updateUser(user: $user) {
      ok
    }
  }
`);

export const DeleteUser = graphql(`
  mutation DeleteUser($user: String!) {
    deleteUser(userId: $user) {
      ok
    }
  }
`);

export const ListGroups = graphql(`
  query ListGroups {
    groups {
      id
      displayName
      creationDate
    }
  }
`);

export const GetGroup = graphql(`
  query GetGroup($id: Int!) {
    group(groupId: $id) {
      id
      displayName
      creationDate
      uuid
      users {
        id
        displayName
      }
      attributes {
        name
        value
      }
    }
    schema {
      groupSchema {
        attributes {
          ...AttributeSchemaFields
        }
      }
    }
  }
`);

export const CreateGroup = graphql(`
  mutation CreateGroup($group: CreateGroupInput!) {
    createGroupWithDetails(request: $group) {
      id
      displayName
    }
  }
`);

export const UpdateGroup = graphql(`
  mutation UpdateGroup($group: UpdateGroupInput!) {
    updateGroup(group: $group) {
      ok
    }
  }
`);

export const DeleteGroup = graphql(`
  mutation DeleteGroup($group: Int!) {
    deleteGroup(groupId: $group) {
      ok
    }
  }
`);

export const AddUserToGroup = graphql(`
  mutation AddUserToGroup($user: String!, $group: Int!) {
    addUserToGroup(userId: $user, groupId: $group) {
      ok
    }
  }
`);

export const RemoveUserFromGroup = graphql(`
  mutation RemoveUserFromGroup($user: String!, $group: Int!) {
    removeUserFromGroup(userId: $user, groupId: $group) {
      ok
    }
  }
`);

export const AttributeSchemaFields = graphql(`
  fragment AttributeSchemaFields on AttributeSchema {
    name
    attributeType
    isList
    isVisible
    isEditable
    isHardcoded
    isReadonly
  }
`);

export const GetUserSchema = graphql(`
  query GetUserSchema {
    schema {
      userSchema {
        attributes {
          ...AttributeSchemaFields
        }
      }
    }
  }
`);

export const GetGroupSchema = graphql(`
  query GetGroupSchema {
    schema {
      groupSchema {
        attributes {
          ...AttributeSchemaFields
        }
      }
    }
  }
`);

export const CreateUserAttribute = graphql(`
  mutation CreateUserAttribute(
    $name: String!
    $attributeType: AttributeType!
    $isList: Boolean!
    $isVisible: Boolean!
    $isEditable: Boolean!
  ) {
    addUserAttribute(
      name: $name
      attributeType: $attributeType
      isList: $isList
      isVisible: $isVisible
      isEditable: $isEditable
    ) {
      ok
    }
  }
`);

export const CreateGroupAttribute = graphql(`
  mutation CreateGroupAttribute(
    $name: String!
    $attributeType: AttributeType!
    $isList: Boolean!
    $isVisible: Boolean!
    $isEditable: Boolean!
  ) {
    addGroupAttribute(
      name: $name
      attributeType: $attributeType
      isList: $isList
      isVisible: $isVisible
      isEditable: $isEditable
    ) {
      ok
    }
  }
`);

export const DeleteUserAttribute = graphql(`
  mutation DeleteUserAttribute($name: String!) {
    deleteUserAttribute(name: $name) {
      ok
    }
  }
`);

export const DeleteGroupAttribute = graphql(`
  mutation DeleteGroupAttribute($name: String!) {
    deleteGroupAttribute(name: $name) {
      ok
    }
  }
`);
