import jwt from "jsonwebtoken";
import { cookies } from "next/headers";

const JWT_SECRET = process.env.JWT_SECRET || "myjwtsecret";

export async function verifyAuth() {
    const cookieStore = await cookies();
    const token = cookieStore.get("token");

    if (!token) {
        return null;
    }

    try {
        const decoded = jwt.verify(token.value, JWT_SECRET);
        return decoded;
    } catch (error) {
        return null;
    }
}

export async function requireAuth() {
    const user = await verifyAuth();
    if (!user) {
        return { error: "Unauthorized", status: 401 };
    }
    return { user };
}

export async function requireRole(role) {
    const result = await requireAuth();
    if (result.error) {
        return result;
    }
    if (result.user.role !== role) {
        return { error: "Forbidden", status: 403 };
    }
    return result;
}
