/// <reference types="vite/client" />

import type { SuperPawApi } from "../preload";

declare global {
  interface Window {
    superpaw: SuperPawApi;
  }
}
