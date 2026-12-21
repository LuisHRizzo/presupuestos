import type { Role } from '../../types';

export interface ProjectTeamMember {
  id: number;
  nombre: string;
  email: string;
  role: Role;
}
