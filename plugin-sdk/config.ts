export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

export type Config = Record<string, Json>;

export interface FieldHint<MKey extends string = string> {
  labelKey?: MKey;
  descriptionKey?: MKey;
  enumKeys?: readonly MKey[];
  groupKey?: MKey;
  order?: number;
  advanced?: boolean;
  widget?: "textarea" | "password";
  visibleWhen?: { path: string; equals: Json };
}

export interface PluginLocalization<
  M extends Record<string, Record<string, string>> = Record<
    string,
    Record<string, string>
  >,
> {
  defaultLocale: keyof M & string;
  messages: M;
}

export type LogLevel = "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null>;
