import { AccountSettingsCards, ChangePasswordCard, DeleteAccountCard, SignedIn, RedirectToSignIn } from '@daveyplate/better-auth-ui'

const Settings = () => (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-12">
        <RedirectToSignIn />
        <h1 className="display text-4xl md:text-5xl">Account</h1>
        <SignedIn>
            <AccountSettingsCards />
            <ChangePasswordCard />
            <DeleteAccountCard />
        </SignedIn>
    </main>
)

export default Settings
