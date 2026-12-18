import { AppError, messages } from "../../errors.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import type { PublicUser } from "../identity/service.js";
import type { UserRecord, UsersRepository } from "./repository.js";
import type { UserListQuery } from "./schemas.js";

const toDto = (u: UserRecord) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  status: u.status,
  createdAt: u.created_at.toISOString(),
});

export const createUsersService = (
  repo: UsersRepository,
  options: { auditor?: Auditor } = {},
) => {
  const auditor = options.auditor ?? noopAuditor;

  return {
    async list(query: UserListQuery) {
      const { rows, total } = await repo.list(query);
      return {
        items: rows.map(toDto),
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
      if (target.role === "admin") {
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
      return toDto((await repo.findById(id))!);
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
      return toDto((await repo.findById(id))!);
    },
  };
};

export type UsersService = ReturnType<typeof createUsersService>;
