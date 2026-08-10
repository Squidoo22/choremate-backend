/** Shape attached to `request.user` after a successful JWT validation. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}
