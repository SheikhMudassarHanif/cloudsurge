# Architecture

```mermaid
flowchart TD
    subgraph Browser
        UI["Next.js portal<br/>Lab Staff and Doctor"]
    end
    subgraph API["NestJS API (127.0.0.1)"]
        AUTH["Auth guard<br/>session and role check"]
        IMP["Imports<br/>parse, validate, cross-check"]
        RES["Results<br/>search, review"]
        DOMAIN["Domain rules<br/>parsing, validation, flags"]
    end
    DB[("SQLite<br/>results, review list, audit log")]

    UI -->|"/api"| AUTH
    AUTH --> IMP
    AUTH --> RES
    IMP --> DOMAIN
    IMP --> DB
    RES --> DB
    AUTH --> DB
```

## Import flow

```mermaid
flowchart LR
    F["Lab file<br/>CSV or JSON"] --> P["Parse<br/>to common fields"] --> V["Validate and convert"] --> X["Cross-check<br/>duplicates, identity"]
    X -->|safe| R["Results<br/>flagged"]
    X -->|unsafe| H["Review list<br/>with reasons"]
    X -->|repeat| D["Duplicate<br/>logged"]
```
