/** Hamma filialni ko'radigan xodim: admin, menejer yoki filialga biriktirilmagan */
export const seesAllBranches = (user: { role: string; branchId?: number | null }): boolean =>
  user.role === 'ADMIN' || user.role === 'MANAGER' || user.branchId == null;

const ALL_BRANCHES_ROOM = 'branch:all';
const branchRoom = (branchId: number): string => `branch:${branchId}`;

/** Xodim socketi ulanganda kiradigan xona. Roli yoki filiali o'zgarsa socket uziladi (onStaffSessionRevoked) */
export const staffBranchRoom = (user: { role: string; branchId?: number | null }): string =>
  seesAllBranches(user) || user.branchId == null ? ALL_BRANCHES_ROOM : branchRoom(user.branchId);

/** Shu filial yozuvini ko'ra oladigan xodimlar */
export const roomsSeeingBranch = (branchId: number): string[] => [ALL_BRANCHES_ROOM, branchRoom(branchId)];
