import type { AnyElysia } from "elysia";

/** Implemented by every handler so the composition root can mount it without knowing its routes. */
export interface RouteProvider {
  routes(): AnyElysia;
}
