import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
export function retryQuery(failureCount: number, error: unknown) {
  // One retry for a transport failure only. DB outages and API/auth/validation errors need an explicit retry.
  return (
    failureCount < 1 &&
    axios.isAxiosError(error) &&
    !error.response &&
    !axios.isCancel(error)
  );
}
export function createAdminQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: retryQuery,
        retryDelay: 1000,
        staleTime: 15000,
        retryOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
      mutations: { retry: false },
    },
  });
}
