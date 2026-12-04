import { onScopeDispose, shallowRef, type ShallowRef } from "vue";
import type { Config, Json, Snapshot, ThemeContext } from "./index";

export interface UseThemeResult<
  TConfig = Config,
  TKey extends string = string,
> {
  readonly ctx: ThemeContext<TConfig, TKey>;
  readonly config: TConfig;
  readonly state: ShallowRef<Snapshot>;
  t(key: TKey, params?: Record<string, string | number>): string;
  localized(value: Json | Record<string, string> | undefined): string;
  formatLink(url: string): string;
}

/** Reactive Vue composable binding ThemeContext lifecycle, locale and link formatting. */
export function useTheme<
  TConfig = Config,
  TKey extends string = string,
>(ctx: ThemeContext<TConfig, TKey>): UseThemeResult<TConfig, TKey> {
  const state = shallowRef<Snapshot>(ctx.getSnapshot());
  const stop = ctx.subscribe((snapshot) => {
    state.value = snapshot;
  });
  onScopeDispose(stop);

  return {
    ctx,
    config: ctx.config,
    state,
    t(key, params) {
      void state.value.locale;
      return ctx.t(key, params);
    },
    localized(value) {
      void state.value.locale;
      return ctx.localized(value);
    },
    formatLink(url) {
      void state.value.copy.format;
      return ctx.links.format(url);
    },
  };
}
