import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const trips = sqliteTable('trips', {
  id: text('id').primaryKey(),
  accessHash: text('access_hash').notNull(),
  data: text('data').notNull(),
  version: integer('version').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
