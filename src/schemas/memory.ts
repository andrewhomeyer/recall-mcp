import { z } from "zod";
import { MEMORY_TYPES } from "../types.js";
import { MAX_BODY_CHARS } from "../constants.js";

/**
 * A memory name is a kebab-case slug. This is enforced at the schema boundary
 * so that the name is always a safe filename stem: no slashes, no dots, no
 * path-traversal sequences can ever reach the filesystem layer.
 */
export const MemoryNameSchema = z
  .string()
  .min(2, "Name must be at least 2 characters")
  .max(80, "Name must not exceed 80 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Name must be kebab-case: lowercase letters, digits, and single hyphens only (e.g. 'renewal-window')",
  )
  .describe("Stable kebab-case slug identifying the memory (also its filename)");

export const MemoryTypeSchema = z
  .enum(MEMORY_TYPES as unknown as [string, ...string[]])
  .describe("Classification: 'user', 'feedback', 'project', or 'reference'");

export const MemoryDescriptionSchema = z
  .string()
  .min(3, "Description must be at least 3 characters")
  .max(280, "Description must not exceed 280 characters")
  .describe("One-line summary used to decide relevance during recall");

export const MemoryBodySchema = z
  .string()
  .min(1, "Body cannot be empty")
  .max(MAX_BODY_CHARS, `Body must not exceed ${MAX_BODY_CHARS} characters`)
  .describe("The fact itself, in Markdown. May link other memories with [[name]]");
