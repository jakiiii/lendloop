import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const category = v.union(
  v.literal("Power tools"),
  v.literal("Garden"),
  v.literal("Kitchen"),
  v.literal("Camping"),
  v.literal("Hand tools"),
  v.literal("Other"),
);
export const condition = v.union(
  v.literal("New"),
  v.literal("Excellent"),
  v.literal("Good"),
  v.literal("Fair"),
);
export const requestStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
);
export default defineSchema({
  users: defineTable({
    identitySubject: v.string(),
    displayName: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    isTrustedLender: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_identitySubject", ["identitySubject"])
    .index("by_role", ["role"]),
  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    status: v.union(v.literal("active"), v.literal("archived")),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_category_status", ["category", "status"])
    .index("by_status", ["status"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["category", "status"],
    }),
  borrowRequests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.number(),
    endDate: v.number(),
    status: requestStatus,
    createdAt: v.number(),
    updatedAt: v.number(),
    respondedAt: v.optional(v.number()),
  })
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_tool_status", ["toolId", "status"]),
  loans: defineTable({
    requestId: v.id("borrowRequests"),
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.number(),
    dueDate: v.number(),
    status: v.union(v.literal("active"), v.literal("returned")),
    returnedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_request", ["requestId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_tool", ["toolId"])
    .index("by_tool_status", ["toolId", "status"])
    .index("by_status_dueDate", ["status", "dueDate"]),
  automationEvents: defineTable({
    type: v.string(),
    requestId: v.id("borrowRequests"),
    recipientId: v.id("users"),
    toolName: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("delivered"),
      v.literal("failed"),
    ),
    attempts: v.number(),
    nextAttemptAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    error: v.optional(v.string()),
  }).index("by_status", ["status"]),
  notifications: defineTable({
    eventId: v.id("automationEvents"),
    recipientId: v.id("users"),
    type: v.string(),
    createdAt: v.number(),
  })
    .index("by_event", ["eventId"])
    .index("by_recipient", ["recipientId"]),
  reminders: defineTable({
    loanId: v.id("loans"),
    key: v.string(),
    status: v.union(
      v.literal("claimed"),
      v.literal("sent"),
      v.literal("failed"),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"]),
  integrationNonces: defineTable({ nonce: v.string(), expiresAt: v.number() })
    .index("by_nonce", ["nonce"])
    .index("by_expiry", ["expiresAt"]),
  auditLogs: defineTable({
    actorId: v.id("users"),
    action: v.string(),
    resource: v.string(),
    createdAt: v.number(),
  }).index("by_actor", ["actorId"]),
});
