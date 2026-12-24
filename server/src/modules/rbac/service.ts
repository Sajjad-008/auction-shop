import { AppError, messages } from "../../errors.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import type { PublicUser } from "../identity/service.js";
import type {
  RbacRepository,
  RoleRecord,
  UserRoleRecord,
} from "./repository.js";
import type { CreateRoleInput, UpdateRoleInput } from "./schemas.js";

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code: unknown }).code === "23505";

const roleDto = (r: RoleRecord, permissions: string[], userCount: number) => ({
  id: r.id,
  key: r.key,
  name: r.name,
  description: r.description,
  isSystem: r.is_system,
  isActive: r.is_active,
  permissions,
  userCount,
});

const userRoleDto = (r: UserRoleRecord) => ({
  id: r.id,
  key: r.key,
  name: r.name,
  active: r.is_active,
});

export const createRbacService = (
  repo: RbacRepository,
  options: { auditor?: Auditor } = {},
) => {
  const auditor = options.auditor ?? noopAuditor;

  const mustFindRole = async (id: number): Promise<RoleRecord> => {
    const role = await repo.findRole(id);
    if (!role) throw new AppError(404, "ROLE_NOT_FOUND", messages.roleNotFound);
    return role;
  };

  const checkPermissions = async (keys: string[]): Promise<void> => {
    if ((await repo.unknownPermissions(keys)).length > 0) {
      throw new AppError(422, "VALIDATION_ERROR", messages.validation, {
        permissions: messages.unknownPermissions,
      });
    }
  };

  const oneRole = async (id: number) => {
    const role = await mustFindRole(id);
    return roleDto(
      role,
      await repo.rolePermissions(id),
      await repo.countUsers(id),
    );
  };

  // قواعد مشترک اختصاص و لغو نقش
  const checkAssignment = async (
    admin: PublicUser,
    userId: number,
    roleId: number,
  ): Promise<RoleRecord> => {
    if (userId === admin.id)
      throw new AppError(409, "CANNOT_MODIFY_SELF", messages.cannotModifySelf);
    if (!(await repo.findUser(userId)))
      throw new AppError(404, "USER_NOT_FOUND", messages.userNotFound);
    const role = await mustFindRole(roleId);
    if (role.key === "admin" && !admin.roles.includes("admin")) {
      throw new AppError(
        403,
        "ADMIN_ROLE_RESTRICTED",
        messages.adminRoleRestricted,
      );
    }
    return role;
  };

  return {
    async listPermissions() {
      return (await repo.listPermissions()).map((p) => ({
        key: p.key,
        group: p.group_key,
        description: p.description,
      }));
    },

    async listRoles() {
      return (await repo.listRoles()).map((r) =>
        roleDto(r, r.permissions, r.user_count),
      );
    },

    async createRole(admin: PublicUser, input: CreateRoleInput) {
      const permissions = [...new Set(input.permissions)];
      await checkPermissions(permissions);

      let id: number;
      try {
        id = await repo.createRole({
          key: input.key,
          name: input.name,
          description: input.description ?? "",
          permissions,
        });
      } catch (error) {
        if (isUniqueViolation(error))
          throw new AppError(409, "ROLE_KEY_TAKEN", messages.roleKeyTaken);
        throw error;
      }

      await auditor.record({
        actorId: admin.id,
        action: "role.create",
        targetType: "role",
        targetId: id,
        detail: `${input.key}: ${permissions.length} permissions`,
      });
      return oneRole(id);
    },

    async updateRole(admin: PublicUser, id: number, patch: UpdateRoleInput) {
      const role = await mustFindRole(id);
      if (
        role.key === "admin" &&
        (patch.permissions !== undefined || patch.isActive !== undefined)
      ) {
        throw new AppError(409, "ROLE_LOCKED", messages.roleLocked);
      }

      let permissions: string[] | undefined;
      const notes: string[] = [role.key];
      if (patch.permissions !== undefined) {
        permissions = [...new Set(patch.permissions)];
        await checkPermissions(permissions);
        const before = await repo.rolePermissions(id);
        notes.push(
          ...permissions.filter((p) => !before.includes(p)).map((p) => `+${p}`),
          ...before
            .filter((p) => !permissions!.includes(p))
            .map((p) => `-${p}`),
        );
      }
      if (patch.isActive !== undefined)
        notes.push(patch.isActive ? "activated" : "deactivated");

      await repo.updateRole(
        id,
        {
          name: patch.name,
          description: patch.description,
          isActive: patch.isActive,
        },
        permissions,
      );
      await auditor.record({
        actorId: admin.id,
        action: "role.update",
        targetType: "role",
        targetId: id,
        detail: notes.join(" "),
      });
      return oneRole(id);
    },

    async deleteRole(admin: PublicUser, id: number): Promise<void> {
      const role = await mustFindRole(id);
      if (role.is_system)
        throw new AppError(409, "ROLE_SYSTEM", messages.roleSystem);
      if ((await repo.countUsers(id)) > 0)
        throw new AppError(409, "ROLE_IN_USE", messages.roleInUse);
      await repo.deleteRole(id);
      await auditor.record({
        actorId: admin.id,
        action: "role.delete",
        targetType: "role",
        targetId: id,
        detail: role.key,
      });
    },

    async assignRole(admin: PublicUser, userId: number, roleId: number) {
      const role = await checkAssignment(admin, userId, roleId);
      if (!role.is_active)
        throw new AppError(409, "ROLE_INACTIVE", messages.roleInactive);
      if (!(await repo.assign(userId, roleId, admin.id))) {
        throw new AppError(
          409,
          "ROLE_ALREADY_ASSIGNED",
          messages.roleAlreadyAssigned,
        );
      }
      await auditor.record({
        actorId: admin.id,
        action: "role.assign",
        targetType: "user",
        targetId: userId,
        detail: role.key,
      });
      return { roles: (await repo.userRoles(userId)).map(userRoleDto) };
    },

    async revokeRole(admin: PublicUser, userId: number, roleId: number) {
      const role = await checkAssignment(admin, userId, roleId);
      const result = await repo.revoke(userId, roleId);
      if (result === "not_assigned")
        throw new AppError(404, "ROLE_NOT_ASSIGNED", messages.roleNotAssigned);
      if (result === "last_admin")
        throw new AppError(409, "LAST_ADMIN", messages.lastAdmin);
      await auditor.record({
        actorId: admin.id,
        action: "role.revoke",
        targetType: "user",
        targetId: userId,
        detail: role.key,
      });
      return { roles: (await repo.userRoles(userId)).map(userRoleDto) };
    },
  };
};

export type RbacService = ReturnType<typeof createRbacService>;
