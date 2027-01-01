// Google can sign anyone in, and an unverified address proves nothing about who typed it.
export function isAllowed(user: { email: string; emailVerified: boolean }, list: string): boolean {
  const email = user.email.toLowerCase();
  return user.emailVerified === true && list.split(",").some((entry) => entry.trim().toLowerCase() === email && email !== "");
}
