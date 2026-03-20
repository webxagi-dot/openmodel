import { Prisma } from "@/generated/prisma/sqlite";

import { prisma } from "@/lib/prisma";
import type { IdentityProviderUpdateInput } from "@/lib/validation";

const organizationSelect = {
  id: true,
  slug: true,
  name: true
} satisfies Prisma.OrganizationSelect;

const providerInclude = {
  organization: {
    select: organizationSelect
  }
} satisfies Prisma.IdentityProviderInclude;

const providerAccountUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  title: true,
  organization: {
    select: organizationSelect
  }
} satisfies Prisma.UserSelect;

const providerDetailInclude = {
  ...providerInclude,
  accounts: {
    orderBy: {
      displayName: "asc"
    },
    include: {
      user: {
        select: providerAccountUserSelect
      }
    }
  }
} satisfies Prisma.IdentityProviderInclude;

export type IdentityProviderRecord = Prisma.IdentityProviderGetPayload<{
  include: typeof providerInclude;
}>;

export type IdentityProviderDetailRecord = Prisma.IdentityProviderGetPayload<{
  include: typeof providerDetailInclude;
}>;

export async function listEnabledIdentityProviders() {
  return prisma.identityProvider.findMany({
    where: {
      enabled: true
    },
    include: providerInclude,
    orderBy: [
      {
        organizationId: "asc"
      },
      {
        name: "asc"
      }
    ]
  });
}

export async function listIdentityProvidersWithAccounts() {
  return prisma.identityProvider.findMany({
    include: providerDetailInclude,
    orderBy: [
      {
        enabled: "desc"
      },
      {
        name: "asc"
      }
    ]
  });
}

export async function getIdentityProviderBySlug(slug: string) {
  return prisma.identityProvider.findUnique({
    where: { slug },
    include: providerDetailInclude
  });
}

export async function updateIdentityProviderConfig(slug: string, input: IdentityProviderUpdateInput) {
  const existing = await prisma.identityProvider.findUnique({
    where: { slug },
    select: { id: true }
  });

  if (!existing) {
    throw new Error("Identity provider not found");
  }

  return prisma.identityProvider.update({
    where: { slug },
    data: {
      name: input.name,
      summary: input.summary,
      buttonLabel: input.buttonLabel,
      clientId: input.clientId,
      scopes: input.scopes,
      discoveryUrl: input.discoveryUrl,
      authorizationUrl: input.authorizationUrl,
      tokenUrl: input.tokenUrl,
      userInfoUrl: input.userInfoUrl,
      enabled: input.enabled
    },
    include: providerDetailInclude
  });
}

export async function authenticateWithProviderAccount(providerSlug: string, providerAccountId: string) {
  const account = await prisma.oAuthAccount.findFirst({
    where: {
      provider: {
        slug: providerSlug,
        enabled: true
      },
      providerAccountId
    },
    include: {
      provider: {
        include: providerInclude
      },
      user: {
        include: {
          organization: {
            select: organizationSelect
          }
        }
      }
    }
  });

  if (!account) {
    return null;
  }

  await prisma.oAuthAccount.update({
    where: {
      id: account.id
    },
    data: {
      lastLoginAt: new Date()
    }
  });

  return account;
}

export function getIdentityProviderKindLabel(kind: string) {
  switch (kind) {
    case "mock_oidc":
      return "Mock OIDC";
    case "oidc":
      return "OIDC";
    case "saml":
      return "SAML";
    default:
      return kind.replaceAll("_", " ");
  }
}
