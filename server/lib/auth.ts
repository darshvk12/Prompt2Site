import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import prisma from './prisma';
import { trustedOrigins } from './env';

const production = process.env.NODE_ENV === 'production';

export const auth = betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    emailAndPassword: { enabled: true },
    user: {
        deleteUser: {
            enabled: true,
            // Projects do not cascade in the database, so an account that had any could not be deleted.
            beforeDelete: async (user) => {
                await prisma.websiteProject.deleteMany({ where: { userId: user.id } });
            },
        },
    },
    trustedOrigins,
    baseURL: process.env.BETTER_AUTH_URL!,
    secret: process.env.BETTER_AUTH_SECRET!,
    advanced: {
        cookies: {
            session_token: {
                name: 'auth_session',
                attributes: {
                    httpOnly: true,
                    secure: production,
                    sameSite: production ? 'none' : 'lax',
                    path: '/',
                },
            },
        },
    },
});
