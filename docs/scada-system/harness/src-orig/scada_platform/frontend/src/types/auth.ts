export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  email?: string | null;
  roles: string[];
  permissions: string[];
  plantIds: number[];
  workshopIds: number[];
  projectIds: number[];
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}
