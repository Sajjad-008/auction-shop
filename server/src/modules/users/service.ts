import { AppError, messages } from "../../errors.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import { primaryRole } from "../identity/access.js";
import type { PublicUser } from "../identity/service.js";
import type {
  UserRecord,
  UserRoleInfo,
  UsersRepository,
} from "./repository.js";
import type { UserListQuery } from "./schemas.js";

const toDto = (u: UserRecord, roles: UserRoleInfo[]) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: primaryRole(roles.filter((r) => r.is_active).map((r) => r.key)),
  roles: roles.map((r) => ({
    id: r.id,
    key: r.key,
    name: r.name,
    active: r.is_active,
  })),
  status: u.status,
  createdAt: u.created_at.toISOString(),
});

export const createUsersService = (
  repo: UsersRepository,
  options: { auditor?: Auditor } = {},
) => {
  const auditor = options.auditor ?? noopAuditor;

  const one = async (id: number) => {
    const user = (await repo.findById(id))!;
    return toDto(user, await repo.rolesOf([id]));
  };

  return {
    async list(query: UserListQuery) {
      const { rows, total } = await repo.list(query);
      const roles = await repo.rolesOf(rows.map((row) => row.id));
      return {
        items: rows.map((row) =>
          toDto(
            row,
            roles.filter((r) => r.user_id === row.id),
          ),
        ),
        page: query.page,
        pageSize: query.pageSize,
        total,
      };
    },

    async suspend(admin: PublicUser, id: number, reason: string) {
      const target = await repo.findById(id);
      if (!target)
        throw new AppError(404, "USER_NOT_FOUND", messages.userNotFound);
      if (target.id === admin.id) {
        throw new AppError(
          409,
          "CANNOT_SUSPEND_SELF",
          messages.cannotSuspendSelf,
        );
      }
      if ((await repo.rolesOf([id])).some((r) => r.key === "admin")) {
        throw new AppError(
          409,
          "CANNOT_SUSPEND_ADMIN",
          messages.cannotSuspendAdmin,
        );
      }
      if (!(await repo.setStatus(id, "active", "suspended"))) {
        throw new AppError(409, "INVALID_STATE", messages.invalidState);
      }
      await auditor.record({
        actorId: admin.id,
        action: "user.suspend",
        targetType: "user",
        targetId: id,
        detail: reason,
      });
      return one(id);
    },

    async reactivate(admin: PublicUser, id: number) {
      if (!(await repo.setStatus(id, "suspended", "active"))) {
        throw new AppError(
          404,
          "USER_NOT_FOUND",
          messages.suspendedUserNotFound,
        );
      }
      await auditor.record({
        actorId: admin.id,
        action: "user.reactivate",
        targetType: "user",
        targetId: id,
      });
      return one(id);
    },
  };
};

export type UsersService = ReturnType<typeof createUsersService>;
