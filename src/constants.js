const DEFAULT_REGION = "us";

const REGIONS = {
  us: {
    label: "Production US",
    identityBaseUrl: "https://identity.filevine.com",
    apiBaseUrl: "https://api.filevine.io/v2",
    userOrgsUrl: "https://api.filevineapp.com/fv-app/v2/utils/GetUserOrgsWithToken",
  },
  ca: {
    label: "Production Canada",
    identityBaseUrl: "https://identity.filevine.ca",
    apiBaseUrl: "https://api.filevine.ca/v2",
    userOrgsUrl: "https://api.filevineapp.ca/fv-app/v2/utils/GetUserOrgsWithToken",
  },
};

const DEFAULT_SCOPE =
  "fv.api.gateway.access tenant filevine.v2.api.* openid email fv.auth.tenant.read";

module.exports = {
  DEFAULT_REGION,
  DEFAULT_SCOPE,
  REGIONS,
};
