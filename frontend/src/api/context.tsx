import React, { createContext, useContext } from "react";
import type { WorkLogApi } from "./types";
import { wailsApi } from "./wailsApi";

const ApiContext = createContext<WorkLogApi>(wailsApi);

export function ApiProvider({
  api = wailsApi,
  children,
}: {
  api?: WorkLogApi;
  children: React.ReactNode;
}) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}

export function useApi(): WorkLogApi {
  return useContext(ApiContext);
}
