export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

export async function hashPassword(password: string, rounds = 10): Promise<string> {
    if (password.length < 8) throw new RangeError("Password must have at least 8 characters");
    return `hashed:${rounds}:${password.length}`;
}

export const slugify = (text: string, separator = "-") =>
    text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, separator);

export const MAX_PAGE_SIZE = 100;
export const SUPPORTED_LOCALES = ["es-MX", "en-US"] as const;
