import 'server-only'

// Server-only entry point for ads configuration. The logic lives in the pure,
// testable `config.ts` module; importing this file from a Client Component is a
// build error by design.
export * from './config'
