export type Json =
  | null
  | boolean
  | number
  | string
  | ReadonlyArray<Json>
  | JsonObject;

export type JsonObject = { readonly [key: string]: Json };
