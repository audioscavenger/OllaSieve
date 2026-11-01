## Providers quota specifics: Vercel

For Vercel, each thinking run is a request, and vercel blocks us after 5 runs each time.
Then we get the following toast in OpenChamber:

```
Opencode failed to send a message. Retry attempt info: Rate limit exceeded for nvidia/nemotron-3.5-lightning-free for provider nvidia: this team's limit of 5 requests per minute (per region) was reached. Retry after 58s.
```

It looks like a hardstop, but it actually recovers, and runs start again. To be hanged again after same limit is reached.

Solution: OllaSurf counts runs and interrupts/delays them after Vercel's limit -1, then release the runs and restart the counter.

Domain: should be global, and per-provider activated.

To be grilled with docs.
