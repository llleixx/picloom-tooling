import type { ConfigSchema, FieldSchema, ParamsSchema } from "./schema";
import type { PackageLocalization } from "./package-localization";

export interface PackageMetadata extends PackageLocalization {
  id: string;
  version: string;
  apiVersion: 1;
  author?: string;
}

export type PluginKind = "path" | "storage" | "processor";
export type Stage = "upload" | "access" | "post_save";

export interface ManualProcessing {
  kind: "transform" | "organize";
  direct: boolean;
  external: boolean;
  paramsSchema?: ParamsSchema;
}

export interface StageManifest {
  manual?: ManualProcessing;
  configSchemaVersion: number;
  configSchema: ConfigSchema;
  paramsSchema?: ParamsSchema;
  cacheable?: boolean;
}

interface PluginBaseManifest<K extends PluginKind> extends PackageMetadata {
  kind: K;
  entry: string;
  workers?: string[];
}

export interface PathPluginManifest extends PluginBaseManifest<"path"> {
  configSchemaVersion: number;
  configSchema: ConfigSchema;
}

export interface StoragePluginManifest extends PluginBaseManifest<"storage"> {
  configSchemaVersion: number;
  configSchema: ConfigSchema;
  localDirectory?: { configPath: string };
  maxFileBytes?: number;
}

export interface ProcessorPluginManifest extends PluginBaseManifest<"processor"> {
  stages: Partial<Record<Stage, StageManifest>>;
}

export type PluginManifest<K extends PluginKind = PluginKind> = K extends "path"
  ? PathPluginManifest
  : K extends "storage"
    ? StoragePluginManifest
    : K extends "processor"
      ? ProcessorPluginManifest
      : PathPluginManifest | StoragePluginManifest | ProcessorPluginManifest;

export type ThemePage = "home" | "login";

export interface ThemeManifest extends PackageMetadata {
  pages: Partial<Record<ThemePage, { entry: string; styles?: string[] }>>;
  styles?: string[];
  preview?: string;
  configSchema: FieldSchema & { type: "object" };
}
