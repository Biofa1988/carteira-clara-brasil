import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getBenchmark } from "@/lib/benchmark.functions";

/**
 * Portfolio vs IFIX over the last 12 months (total return).
 * The server fetches 13 monthly closes per fund, so it is cached for a few hours in the browser.
 */
export function useBenchmark(enabled = true) {
  const fetchBenchmark = useServerFn(getBenchmark);
  return useQuery({
    queryKey: ["benchmark"],
    queryFn: () => fetchBenchmark(),
    enabled,
    staleTime: 6 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
