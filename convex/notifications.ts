import { query } from "./_generated/server";
import { requireUser } from "./lib/access";

/** Recipient-scoped mock notification inbox, never exposing identity or transport secrets. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_recipient", (q) => q.eq("recipientId", user._id))
      .order("desc")
      .take(10);
    return Promise.all(
      notifications.map(async (notification) => {
        const event = await ctx.db.get(notification.eventId);
        return {
          _id: notification._id,
          type: notification.type,
          toolName: event?.toolName ?? "Tool",
          createdAt: notification.createdAt,
        };
      }),
    );
  },
});
