import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import useAppContext from "../../hooks/useAppContext";
import { canAny } from "../../utils/access";
import Forbidden from "./Forbidden";

interface Props {
  permission: string | string[];
  guestOk?: boolean;
  children: ReactNode;
}

export default function PermissionGuard({
  permission,
  guestOk = false,
  children,
}: Props) {
  const { user } = useAppContext();
  const { pathname } = useLocation();

  if (!user) {
    if (guestOk) return <>{children}</>;
    return <Navigate to="/login" state={{ from: pathname }} replace />;
  }

  if (canAny(user, ([] as string[]).concat(permission))) {
    return <>{children}</>;
  }

  return <Forbidden currentRole={user.role} />;
}
