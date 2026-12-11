# ADR-013: Monorepo with Turborepo
**Nav group**: foundation
**Nav order**: 70

**Date**: 2025-12-29
**Status**: Implemented
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Development Team
**Related**: package.json, turbo.json

## In plain words

The record decided to keep all of Karmyq's code in one repository, called a monorepo, and to use a build tool named Turborepo. The repository holds the web app, the mobile app, the services and one shared package of common code. Turborepo rebuilds only what changed, runs builds in parallel and skips work it has already done. The record says one repository lets a change to shared code and every place that uses it land together. It also says refactoring is easier and every service uses the same shared code. It accepted a larger repository, a longer first download, a learning curve and more merge conflicts. It rejected a separate repository for each service and two other monorepo tools, Lerna and Nx.

What it means for you: the record asks contributors to work in one place and import shared code from one package. Members see no change from this record.

Does it still hold? The record is marked Implemented. Parts of this record no longer match the code; they are listed for review in [IDEAS.md](../IDEAS.md). [ADR-023](ADR-023-infrastructure-standardization.md), dated 2026-01-09, lists it as related and does not change it. [ADR-028](ADR-028-npm-workspace-docker-build.md), dated 2026-01-30 and also Implemented, makes the shared code a package that is compiled before services use it, so Docker builds work. It leaves the one-repository and Turborepo choices in place. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-013 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-013-monorepo-turborepo.md)

### Context

Karmyq has multiple applications (frontend web, mobile) and shared code (utilities, types, schemas). We needed to decide how to organize the codebase.

### Decision

**Use a monorepo with Turborepo for build orchestration.**

#### Structure

```
karmyq/
├── apps/
│   ├── frontend/          # Next.js web app
│   └── mobile/            # React Native mobile app
├── services/
│   ├── auth-service/      # Microservice
│   ├── community-service/
│   └── ...                # 9 total services
├── packages/
│   └── shared/            # Shared utilities, types, middleware
└── infrastructure/
    ├── docker/
    └── postgres/
```

#### Shared Package

```typescript
// packages/shared/src/
├── middleware/         # Auth, logging, error handling
├── types/             # TypeScript interfaces
├── schemas/           # Zod validation
├── utils/             # Helper functions
└── constants/         # Shared constants
```

**Import Pattern:**
```typescript
import { authenticateToken } from '@karmyq/shared/middleware/auth';
import { sendSuccess } from '@karmyq/shared/utils/response';
import { RidePayloadSchema } from '@karmyq/shared/schemas/requests/ride';
```

#### Turborepo Benefits

- **Dependency Awareness**: Only rebuilds affected packages
- **Parallel Execution**: Builds multiple services concurrently
- **Caching**: Skips unchanged packages
- **Task Pipelines**: Defines build order

```json
{
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", ".next/**"]
    },
    "test": {
      "dependsOn": ["build"]
    }
  }
}
```

### Consequences

#### Positive

- **Code Sharing**: Single source of truth for types, utilities
- **Atomic Commits**: Change interface + all implementations together
- **Refactoring Easier**: Find all usages across codebase
- **Consistent Versions**: All services use same shared code version
- **Fast Builds**: Turborepo caching speeds up CI/CD

#### Negative

- **Repo Size**: Larger repository than multi-repo
- **Clone Time**: Longer initial clone
- **Build Complexity**: Turborepo learning curve
- **Merge Conflicts**: More likely with single repo

### Alternatives Considered

#### Alternative 1: Multi-Repo (Polyrepo)

- **Description**: Separate repo for each service, separate npm packages
- **Why rejected**: Version coordination nightmare, harder refactoring

#### Alternative 2: Lerna

- **Description**: Older monorepo tool
- **Why rejected**: Turborepo faster, better caching, more modern

#### Alternative 3: Nx

- **Description**: More feature-rich monorepo tool
- **Why rejected**: Overkill for our needs, steeper learning curve

### References

- Root package.json: `package.json`
- Turborepo config: `turbo.json`
- Shared package: `packages/shared/`
- Turborepo docs: https://turbo.build/repo
