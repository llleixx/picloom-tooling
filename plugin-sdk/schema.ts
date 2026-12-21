import type { Config, FieldHint, Json } from "./config";

export type SchemaType =
  "object" | "array" | "string" | "number" | "integer" | "boolean" | "null";

export type SchemaFormat =
  | "date"
  | "time"
  | "date-time"
  | "duration"
  | "email"
  | "hostname"
  | "ipv4"
  | "ipv6"
  | "uri"
  | "uri-reference"
  | "uuid"
  | "regex";

interface Composition<T> {
  allOf?: readonly T[];
  anyOf?: readonly T[];
  oneOf?: readonly T[];
  not?: T;
  if?: T;
  then?: T;
  else?: T;
}

interface ScalarConstraints {
  enum?: readonly Json[];
  const?: Json;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: SchemaFormat;
}

export interface SchemaConstraint
  extends ScalarConstraints, Composition<SchemaConstraint> {
  $schema?: string;
  type?: SchemaType;
  properties?: Record<string, SchemaConstraint>;
  items?: SchemaConstraint;
  required?: readonly string[];
  additionalProperties?: false;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  default?: never;
  "x-ui"?: never;
  "x-sensitive"?: never;
  "x-immutable"?: never;
  "x-localized"?: never;
}

export interface FieldSchema<MKey extends string = string> extends Omit<
  SchemaConstraint,
  | "type"
  | "properties"
  | "items"
  | "default"
  | "x-ui"
  | "x-sensitive"
  | "x-immutable"
> {
  type: SchemaType;
  properties?: Record<string, FieldSchema<MKey>>;
  items?: FieldSchema<MKey>;
  default?: Json;
  "x-ui"?: FieldHint<MKey>;
  "x-sensitive"?: boolean;
  "x-immutable"?: boolean;
}

export interface ConfigSchema<
  MKey extends string = string,
> extends FieldSchema<MKey> {
  type: "object";
  "x-sensitive"?: false;
}

export type ParameterType = "string" | "number" | "integer" | "boolean";
export type ParameterValue = string | number | boolean;

export interface ParameterConstraint
  extends ScalarConstraints, Composition<ParameterConstraint> {
  $schema?: string;
  type?: ParameterType;
  enum?: readonly ParameterValue[];
  const?: ParameterValue;
  default?: never;
  "x-ui"?: never;
  "x-sensitive"?: never;
  "x-immutable"?: never;
  "x-localized"?: never;
}

export interface ParameterSchema<MKey extends string = string> extends Omit<
  ParameterConstraint,
  "type" | "default" | "x-ui"
> {
  type: ParameterType;
  default?: ParameterValue;
  "x-ui"?: FieldHint<MKey>;
}

export interface ParamsSchema<MKey extends string = string> {
  $schema?: string;
  type: "object";
  properties?: Record<string, ParameterSchema<MKey>>;
  additionalProperties?: false;
  "x-ui"?: FieldHint<MKey>;
}

// --- Compile-time Schema Inference ---

type Simplify<T> = { [K in keyof T]: T[K] } & {};

type HasSensitive<N> = N extends { readonly "x-sensitive": true }
  ? true
  : N extends { readonly type: "array"; readonly items: infer I }
    ? HasSensitive<I>
    : N extends { readonly type: "object"; readonly properties: infer P }
      ? true extends { [K in keyof P]: HasSensitive<P[K]> }[keyof P]
        ? true
        : false
      : false;

type IsPureSensitive<N> = N extends { readonly "x-sensitive": true }
  ? true
  : N extends { readonly type: "array"; readonly items: infer I }
    ? HasSensitive<I>
    : false;

type RequiredKeys<S> = S extends { readonly required: readonly (infer K)[] }
  ? Extract<K, string>
  : never;

type RequiredSecretKeys<N, P> = {
  [K in keyof P & RequiredKeys<N>]: IsPureSensitive<P[K]> extends true
    ? K
    : P[K] extends {
          readonly type: "object";
          readonly properties: infer Children;
        }
      ? RequiredSecretKeys<P[K], Children> extends never
        ? never
        : K
      : never;
}[keyof P & RequiredKeys<N>];

type InferScalar<N> = N extends { readonly const: infer C }
  ? C
  : N extends { readonly enum: readonly (infer E)[] }
    ? E
    : N extends { readonly type: "string" }
      ? string
      : N extends { readonly type: "number" | "integer" }
        ? number
        : N extends { readonly type: "boolean" }
          ? boolean
          : N extends { readonly type: "null" }
            ? null
            : Json;

type InferFullNode<N> = N extends {
  readonly type: "array";
  readonly items: infer I;
}
  ? readonly InferFullNode<I>[]
  : N extends { readonly type: "object"; readonly properties: infer P }
    ? string extends keyof P
      ? Readonly<Config>
      : Simplify<
          {
            readonly [
              K in keyof P as K extends RequiredKeys<N> ? K : never
            ]: InferFullNode<P[K]>;
          } & {
            readonly [
              K in keyof P as K extends RequiredKeys<N> ? never : K
            ]?: InferFullNode<P[K]>;
          }
        >
    : N extends { readonly type: "object" }
      ? Readonly<Record<string, never>>
      : InferScalar<N>;

type InferPublicNode<N> = N extends {
  readonly type: "array";
  readonly items: infer I;
}
  ? readonly InferPublicNode<I>[]
  : N extends { readonly type: "object"; readonly properties: infer P }
    ? string extends keyof P
      ? Readonly<Config>
      : Simplify<
          {
            readonly [
              K in keyof P as IsPureSensitive<P[K]> extends true
                ? never
                : K extends RequiredKeys<N>
                  ? K
                  : never
            ]: InferPublicNode<P[K]>;
          } & {
            readonly [
              K in keyof P as IsPureSensitive<P[K]> extends true
                ? never
                : K extends RequiredKeys<N>
                  ? never
                  : K
            ]?: InferPublicNode<P[K]>;
          }
        >
    : N extends { readonly type: "object" }
      ? Readonly<Record<string, never>>
      : InferScalar<N>;

type InferSecretNode<N> = N extends { readonly "x-sensitive": true }
  ? InferFullNode<N>
  : N extends { readonly type: "array"; readonly items: infer I }
    ? HasSensitive<I> extends true
      ? readonly InferFullNode<I>[]
      : never
    : N extends { readonly type: "object"; readonly properties: infer P }
      ? string extends keyof P
        ? Readonly<Config>
        : Simplify<
            {
              readonly [K in RequiredSecretKeys<N, P>]: InferSecretNode<P[K]>;
            } & {
              readonly [
                K in keyof P as HasSensitive<P[K]> extends true
                  ? K extends RequiredSecretKeys<N, P>
                    ? never
                    : K
                  : never
              ]?: InferSecretNode<P[K]>;
            }
          >
      : never;

export type InferPublicConfig<S> = [S] extends [undefined]
  ? Readonly<Record<string, never>>
  : ConfigSchema<never> extends S
    ? Readonly<Config>
    : InferPublicNode<S>;

export type InferSecretConfig<S> = [S] extends [undefined]
  ? Readonly<Record<string, never>>
  : ConfigSchema<never> extends S
    ? Readonly<Config>
    : InferSecretNode<S>;

export type InferFullConfig<S> = [S] extends [undefined]
  ? Readonly<Record<string, never>>
  : ConfigSchema<never> extends S
    ? Readonly<Config>
    : InferFullNode<S>;

export type InferParams<P> = [P] extends [undefined]
  ? Readonly<Record<string, never>>
  : ParamsSchema<never> extends P
    ? Readonly<Record<string, ParameterValue>>
    : P extends { readonly properties: infer Props }
      ? string extends keyof Props
        ? Readonly<Record<string, ParameterValue>>
        : Simplify<{
            readonly [K in keyof Props]?: InferScalar<Props[K]> &
              ParameterValue;
          }>
      : Readonly<Record<string, never>>;
