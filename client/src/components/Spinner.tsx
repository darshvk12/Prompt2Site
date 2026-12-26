const Spinner = ({ label = 'Loading' }: { label?: string }) => (
    <div className="grid min-h-[60svh] place-items-center" role="status">
        <span className="size-9 animate-spin rounded-full border-4 border-saffron border-r-transparent" />
        <span className="sr-only">{label}</span>
    </div>
)

export default Spinner
