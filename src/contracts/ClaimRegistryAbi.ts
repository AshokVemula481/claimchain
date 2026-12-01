// GENERATED FILE, DO NOT EDIT

export const claimRegistryAbi = [
  {
    inputs: [
      {
        internalType: "address",
        name: "roleManagerAddress",
        type: "address",
      },
      {
        internalType: "address",
        name: "policyRegistryAddress",
        type: "address",
      },
    ],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "approvedAmount",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "claimedAmount",
        type: "uint256",
      },
    ],
    name: "ApprovedAmountExceedsClaim",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotAdmin",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "CallerNotAssignedVerifier",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "CallerNotAuthorizedForInfoRequest",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "CallerNotClaimant",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "policyId",
        type: "uint256",
      },
    ],
    name: "CallerNotHolder",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotInsurerOrAdmin",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotPayoutVault",
    type: "error",
  },
  {
    inputs: [],
    name: "CallerNotVerifier",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "ClaimNotFound",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "verifier",
        type: "address",
      },
    ],
    name: "ConflictOfInterest",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "policyId",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "claimedAmount",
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
    inputs: [
      {
        internalType: "bytes32",
        name: "hash",
        type: "bytes32",
      },
      {
        internalType: "uint256",
        name: "existingClaimId",
        type: "uint256",
      },
    ],
    name: "DuplicateDocument",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "bytes32",
        name: "hash",
        type: "bytes32",
      },
    ],
    name: "DuplicateDocumentInCall",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint8",
        name: "confidence",
        type: "uint8",
      },
    ],
    name: "InvalidConfidence",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "count",
        type: "uint256",
      },
    ],
    name: "InvalidDocumentCount",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "enum IClaimRegistry.ClaimStatus",
        name: "current",
        type: "uint8",
      },
      {
        internalType: "enum IClaimRegistry.ClaimStatus",
        name: "attempted",
        type: "uint8",
      },
    ],
    name: "InvalidStatusTransition",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "policyId",
        type: "uint256",
      },
    ],
    name: "PolicyInactive",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "total",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "max",
        type: "uint256",
      },
    ],
    name: "TotalDocumentsExceeded",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "verifier",
        type: "address",
      },
    ],
    name: "VerifierRoleRequired",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroApprovedAmount",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroClaimedAmount",
    type: "error",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "index",
        type: "uint256",
      },
    ],
    name: "ZeroDocumentHash",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroIncidentHash",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroNoteHash",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroPayoutVault",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroPolicyRegistry",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroReasonHash",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroReportHash",
    type: "error",
  },
  {
    inputs: [],
    name: "ZeroRoleManager",
    type: "error",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "insurer",
        type: "address",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "approvedAmount",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "reasonHash",
        type: "bytes32",
      },
    ],
    name: "ClaimApproved",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "verifier",
        type: "address",
      },
      {
        indexed: true,
        internalType: "address",
        name: "assignedBy",
        type: "address",
      },
    ],
    name: "ClaimAssigned",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "verifier",
        type: "address",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "reportHash",
        type: "bytes32",
      },
      {
        indexed: false,
        internalType: "uint8",
        name: "confidence",
        type: "uint8",
      },
    ],
    name: "ClaimFlagged",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "approvedAmount",
        type: "uint256",
      },
    ],
    name: "ClaimPaid",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "insurer",
        type: "address",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "reasonHash",
        type: "bytes32",
      },
    ],
    name: "ClaimRejected",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "enum IClaimRegistry.ClaimStatus",
        name: "oldStatus",
        type: "uint8",
      },
      {
        indexed: false,
        internalType: "enum IClaimRegistry.ClaimStatus",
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
    name: "ClaimStatusChanged",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "uint256",
        name: "policyId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "claimant",
        type: "address",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "claimedAmount",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "incidentHash",
        type: "bytes32",
      },
      {
        indexed: false,
        internalType: "bytes32[]",
        name: "documentHashes",
        type: "bytes32[]",
      },
    ],
    name: "ClaimSubmitted",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "verifier",
        type: "address",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "reportHash",
        type: "bytes32",
      },
      {
        indexed: false,
        internalType: "uint8",
        name: "confidence",
        type: "uint8",
      },
    ],
    name: "EvidenceVerified",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "bytes32[]",
        name: "newDocumentHashes",
        type: "bytes32[]",
      },
    ],
    name: "InfoProvided",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        indexed: true,
        internalType: "address",
        name: "requestedBy",
        type: "address",
      },
      {
        indexed: false,
        internalType: "bytes32",
        name: "noteHash",
        type: "bytes32",
      },
    ],
    name: "InfoRequested",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "oldVault",
        type: "address",
      },
      {
        indexed: true,
        internalType: "address",
        name: "newVault",
        type: "address",
      },
    ],
    name: "PayoutVaultSet",
    type: "event",
  },
  {
    inputs: [],
    name: "MAX_DOCUMENTS",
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
    inputs: [],
    name: "MAX_TOTAL_DOCUMENTS",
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
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "approvedAmount",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "reasonHash",
        type: "bytes32",
      },
    ],
    name: "approveClaim",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "address",
        name: "verifier",
        type: "address",
      },
    ],
    name: "assignVerifier",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "claimCount",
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
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "claimForVerification",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "claimant",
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
    name: "claimsOfClaimant",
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
    inputs: [
      {
        internalType: "bytes32",
        name: "hash",
        type: "bytes32",
      },
    ],
    name: "documentOwner",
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
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "reportHash",
        type: "bytes32",
      },
      {
        internalType: "uint8",
        name: "confidence",
        type: "uint8",
      },
    ],
    name: "flagClaim",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "getClaim",
    outputs: [
      {
        components: [
          {
            internalType: "uint256",
            name: "id",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "policyId",
            type: "uint256",
          },
          {
            internalType: "address",
            name: "claimant",
            type: "address",
          },
          {
            internalType: "uint256",
            name: "claimedAmount",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "approvedAmount",
            type: "uint256",
          },
          {
            internalType: "enum IClaimRegistry.ClaimStatus",
            name: "status",
            type: "uint8",
          },
          {
            internalType: "bytes32",
            name: "incidentHash",
            type: "bytes32",
          },
          {
            internalType: "bytes32[]",
            name: "documentHashes",
            type: "bytes32[]",
          },
          {
            internalType: "address",
            name: "assignedVerifier",
            type: "address",
          },
          {
            internalType: "bytes32",
            name: "reportHash",
            type: "bytes32",
          },
          {
            internalType: "uint8",
            name: "confidence",
            type: "uint8",
          },
          {
            internalType: "bool",
            name: "flagged",
            type: "bool",
          },
          {
            internalType: "uint256",
            name: "submittedAt",
            type: "uint256",
          },
          {
            internalType: "uint256",
            name: "updatedAt",
            type: "uint256",
          },
        ],
        internalType: "struct IClaimRegistry.Claim",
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
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "getPayoutInfo",
    outputs: [
      {
        internalType: "address",
        name: "claimant",
        type: "address",
      },
      {
        internalType: "address",
        name: "issuer",
        type: "address",
      },
      {
        internalType: "uint256",
        name: "approvedAmount",
        type: "uint256",
      },
      {
        internalType: "enum IClaimRegistry.ClaimStatus",
        name: "status",
        type: "uint8",
      },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
    ],
    name: "markPaid",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "address",
        name: "",
        type: "address",
      },
    ],
    name: "outstandingApproved",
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
    name: "payoutVault",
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
    inputs: [],
    name: "policyRegistry",
    outputs: [
      {
        internalType: "contract IPolicyRegistry",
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
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "reasonHash",
        type: "bytes32",
      },
    ],
    name: "rejectClaim",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "noteHash",
        type: "bytes32",
      },
    ],
    name: "requestInfo",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "bytes32[]",
        name: "newDocumentHashes",
        type: "bytes32[]",
      },
    ],
    name: "respondToInfo",
    outputs: [],
    stateMutability: "nonpayable",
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
        name: "vault",
        type: "address",
      },
    ],
    name: "setPayoutVault",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      {
        internalType: "uint256",
        name: "policyId",
        type: "uint256",
      },
      {
        internalType: "uint256",
        name: "claimedAmount",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "incidentHash",
        type: "bytes32",
      },
      {
        internalType: "bytes32[]",
        name: "documentHashes",
        type: "bytes32[]",
      },
    ],
    name: "submitClaim",
    outputs: [
      {
        internalType: "uint256",
        name: "claimId",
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
        name: "claimId",
        type: "uint256",
      },
      {
        internalType: "bytes32",
        name: "reportHash",
        type: "bytes32",
      },
      {
        internalType: "uint8",
        name: "confidence",
        type: "uint8",
      },
    ],
    name: "verifyClaim",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
] as const;
