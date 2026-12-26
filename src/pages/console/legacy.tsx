import { Navigate, useLocation } from "react-router";
import { consolePath } from "../../lib/console-paths";

/** Sends old /seller and /admin addresses to the matching Store Console page. */
export function LegacyRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={consolePath(`${pathname}${search}${hash}`)} replace />;
}
