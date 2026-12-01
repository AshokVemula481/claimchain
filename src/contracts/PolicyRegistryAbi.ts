// GENERATED FILE, DO NOT EDIT

export const policyRegistryAbi = [
  {
    inputs: [
      {
        internalType: "address",
        name: "roleManagerAddress",
        type: "address",
      },
    ],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    inputs: [],
    name: "CallerNotAdmin",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotClaimRegistry",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotInsurer",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotIssuerOrAdmin",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "claimSubmittedAt",
        type: "uint256",
      },
    ],
    name: "ClaimSubmissionOutsidePolicyPeriod",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "requested",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "remaining",
        type: "uint256",
      },
    ],
    name: "CoverageExceeded",
    type: "error",
  },
  {
    inputs: [],
    name: "InvalidPolicyPeriod",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "enum IPolicyRegistry.PolicyStatus",
        name: "current",
        type: "uint8",
      },
      {
        internalType: "enum IPolicyRegistry.PolicyStatus",
        name: "attempted",
        type: "uint8",
      },
    ],
    name: "InvalidStatusTransition",
    type: "error",
  },
  {
    inputs: [],
    name: "PolicyAlreadyEnded",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "PolicyEnded",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        internalType: "enum IPolicyRegistry.PolicyStatus",
        name: "status",
        type: "uint8",
      },
    ],
    name: "PolicyNotConsumable",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "PolicyNotExpired",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "PolicyNotFound",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroCoverageAmount",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroHolder",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroRoleManager",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroTermsHash",
    type: "error",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "oldAddr",
        type: "address",
      },
      {
        indexed: true,
        internalType: "address",
        name: "newAddr",
        type: "address",
      },
    ],
    name: "ClaimRegistrySet",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "amount",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "remaining",
        type: "uint256",
      },
    ],
    name: "CoverageConsumed",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "holder",
        type: "address",
      },
      {
        indexed: true,
        internalType: "address",
        name: "issuer",
        type: "address",
      },
      {
        indexed: false,
        internalType: "enum IPolicyRegistry.PolicyType",
        name: "policyType",
        type: "uint8",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "coverageAmount",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "termsHash",
        type: "bytes32",
      },
    ],
    name: "PolicyIssued",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "enum IPolicyRegistry.PolicyStatus",
        name: "oldStatus",
        type: "uint8",
      },
      {
        indexed: false,
        internalType: "enum IPolicyRegistry.PolicyStatus",
        name: "newStatus",
        type: "uint8",
      },
      {
        indexed: true,
        internalType: "address",
        name: "actor",
        type: "address",
      },
    ],
    name: "PolicyStatusChanged",
    type: "event",
  },
  {
    inputs: [],
    name: "MAX_PAGE_SIZE",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "cancelPolicy",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "claimRegistry",
    outputs: [
      {
        internalType: "address",
        name: "",
        type: "address",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "amount",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "claimSubmittedAt",
        type: "uint256",
      },
    ],
    name: "consumeCoverage",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "getPolicy",
    outputs: [
      {
        components: [
          {
            internalType: "uint256",
            name: "id",
            type: "uint256",
          },
          {
            internalType: "address",
            name: "holder",
            type: "address",
          },
          {
            internalType: "enum IPolicyRegistry.PolicyType",
            name: "policyType",
            type: "uint8",
          },
          {
            internalType: "uint256",
            name: "coverageAmount",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "coverageUsed",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "premium",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "startDate",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "endDate",
            type: "uint256",
          },
          {
            internalType: "enum IPolicyRegistry.PolicyStatus",
            name: "status",
            type: "uint8",
          },
          {
            internalType: "bytes32",
            name: "termsHash",
            type: "bytes32",
          },
          {
            internalType: "address",
            name: "issuer",
            type: "address",
          },
          {
            internalType: "uint256",
            name: "issuedAt",
            type: "uint256",
          },
        ],
        internalType: "struct IPolicyRegistry.Policy",
        name: "",
        type: "tuple",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "isActive",
    outputs: [
      {
        internalType: "bool",
        name: "",
        type: "bool",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "holder",
        type: "address",
      },
      {
        internalType: "enum IPolicyRegistry.PolicyType",
        name: "policyType",
        type: "uint8",
      },
      {
        internalType: "uint256",
        name: "coverageAmount",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "premium",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "startDate",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "endDate",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "termsHash",
        type: "bytes32",
      },
    ],
    name: "issuePolicy",
    outputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "markExpired",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "holder",
        type: "address",
      },
      {
        internalType: "uint256",
        name: "offset",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "limit",
        type: "uint256",
      },
    ],
    name: "policiesOfHolder",
    outputs: [
      {
        internalType: "uint256[]",
        name: "",
        type: "uint256[]",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "policyCount",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "reactivatePolicy",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "remainingCoverage",
    outputs: [
      {
        internalType: "uint256",
        name: "",
        type: "uint256",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "roleManager",
    outputs: [
      {
        internalType: "contract IRoleManager",
        name: "",
        type: "address",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "newClaimRegistry",
        type: "address",
      },
    ],
    name: "setClaimRegistry",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "id",
        type: "uint256",
      },
    ],
    name: "suspendPolicy",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
] as const;
