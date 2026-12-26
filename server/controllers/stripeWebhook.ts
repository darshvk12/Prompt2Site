import { Request, Response } from 'express';
import Stripe from 'stripe';
import prisma from '../lib/prisma';

// Adds the purchased credits once, however many times Stripe delivers the event.
const fulfil = (metadata: Stripe.Metadata | null) => {
    const transactionId = metadata?.transactionId;
    if (metadata?.appId !== 'SiteBuilder' || !transactionId) return;
    return prisma.$transaction(async (tx) => {
        const claimed = await tx.transaction.updateMany({
            where: { id: transactionId, isPaid: false },
            data: { isPaid: true },
        });
        if (!claimed.count) return;
        const transaction = await tx.transaction.findUniqueOrThrow({ where: { id: transactionId } });
        await tx.user.update({
            where: { id: transaction.userId },
            data: { credits: { increment: transaction.credits } },
        });
    });
};

export const stripeWebhook = async (request: Request, response: Response) => {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secretKey || !endpointSecret) {
        console.error('Stripe webhook called but STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET is not set');
        return response.sendStatus(503);
    }

    const stripe = new Stripe(secretKey);
    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(request.body, request.headers['stripe-signature'] as string, endpointSecret);
    } catch (error: any) {
        console.log('Webhook signature verification failed.', error.message);
        return response.sendStatus(400);
    }

    if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        if (session.payment_status === 'paid') await fulfil(session.metadata);
    } else if (event.type === 'payment_intent.succeeded') {
        const sessions = await stripe.checkout.sessions.list({ payment_intent: event.data.object.id });
        await fulfil(sessions.data[0]?.metadata ?? null);
    }
    response.json({ received: true });
};
