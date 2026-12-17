/**
 * Fictional sample messages (example.org IdP, example.com SP). The signature
 * values are placeholders, and the certificate is a throwaway self-signed one.
 */
import { deflateSync } from 'fflate';

const SAMPLE_CERT =
  'MIIBkzCCATqgAwIBAgIUCw/TB5y5lrzYOnuIBLvCk5jUwacwCgYIKoZIzj0EAwIwMDEYMBYGA1UEAwwPaWRwLmV4YW1wbGUub3JnMRQwEgYDVQQKDAtFeGFtcGxlIElkUDAeFw0yNjEyMTcyMTA5NTFaFw0zNjEyMTQyMTA5NTFaMDAxGDAWBgNVBAMMD2lkcC5leGFtcGxlLm9yZzEUMBIGA1UECgwLRXhhbXBsZSBJZFAwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAARm6pls6fosLTCujB4VL+hAhZOBmefDq5Y/ldxC+R7pmzRBsI3GP+P9KoCrlSnXlm9P27/gdp2tIP55XHNHZNmFozIwMDAdBgNVHQ4EFgQUuKsGsz/Qm/kIipZQeELCYn+Vn8YwDwYDVR0TAQH/BAUwAwEB/zAKBggqhkjOPQQDAgNHADBEAiAQM6+cDtg+N1nqSMs0I9HthJO5j/0/R+vx+Ci8jic1EQIgUn9yHHRcDW3ApibLxICY7VX5Eqk5AA0ejw1d5f19PcI=';

function toB64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

export function sampleRequestUrl(issueInstant: string): string {
  const xml =
    `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ` +
    `ID="_a7c41e09d2f3" Version="2.0" IssueInstant="${issueInstant}" Destination="https://idp.example.org/sso" ` +
    `AssertionConsumerServiceURL="https://sp.example.com/saml/acs" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST">` +
    `<saml:Issuer>https://sp.example.com/saml/metadata</saml:Issuer>` +
    `<samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress" AllowCreate="true"/>` +
    `</samlp:AuthnRequest>`;
  const b64 = toB64(deflateSync(new TextEncoder().encode(xml), { level: 9 }));
  return `https://idp.example.org/sso?SAMLRequest=${encodeURIComponent(b64)}&RelayState=%2Fdashboard`;
}

export function sampleResponse(now: Date): string {
  const t = (s: number) => iso(new Date(now.getTime() + s * 1000));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_8f3d6c2a91b04e7f" Version="2.0" IssueInstant="${t(0)}" Destination="https://sp.example.com/saml/acs" InResponseTo="_a7c41e09d2f3">
<saml:Issuer>https://idp.example.org/metadata</saml:Issuer>
<samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>
<saml:Assertion ID="_c51b2e7d40a9" Version="2.0" IssueInstant="${t(0)}">
<saml:Issuer>https://idp.example.org/metadata</saml:Issuer>
<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
<ds:SignedInfo>
<ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>
<ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256"/>
<ds:Reference URI="#_c51b2e7d40a9">
<ds:Transforms><ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/><ds:Transform Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/></ds:Transforms>
<ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
<ds:DigestValue>U2FtcGxlIGRpZ2VzdCwgbm90IGEgcmVhbCBvbmUuIQ==</ds:DigestValue>
</ds:Reference>
</ds:SignedInfo>
<ds:SignatureValue>U2FtcGxlIHNpZ25hdHVyZSB2YWx1ZTsgaXQgd2lsbCBub3QgdmVyaWZ5Lg==</ds:SignatureValue>
<ds:KeyInfo><ds:X509Data><ds:X509Certificate>${SAMPLE_CERT}</ds:X509Certificate></ds:X509Data></ds:KeyInfo>
</ds:Signature>
<saml:Subject>
<saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">mira.okafor@example.com</saml:NameID>
<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer">
<saml:SubjectConfirmationData NotOnOrAfter="${t(300)}" Recipient="https://sp.example.com/saml/acs" InResponseTo="_a7c41e09d2f3"/>
</saml:SubjectConfirmation>
</saml:Subject>
<saml:Conditions NotBefore="${t(-30)}" NotOnOrAfter="${t(300)}">
<saml:AudienceRestriction><saml:Audience>https://sp.example.com/saml/metadata</saml:Audience></saml:AudienceRestriction>
</saml:Conditions>
<saml:AuthnStatement AuthnInstant="${t(-4)}" SessionIndex="_s9e27b1" SessionNotOnOrAfter="${t(8 * 3600)}">
<saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext>
</saml:AuthnStatement>
<saml:AttributeStatement>
<saml:Attribute Name="urn:oid:0.9.2342.19200300.100.1.3" FriendlyName="mail" NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"><saml:AttributeValue>mira.okafor@example.com</saml:AttributeValue></saml:Attribute>
<saml:Attribute Name="urn:oid:2.5.4.42" FriendlyName="givenName" NameFormat="urn:oasis:names:tc:SAML:2.0:attrname-format:uri"><saml:AttributeValue>Mira</saml:AttributeValue></saml:Attribute>
<saml:Attribute Name="groups"><saml:AttributeValue>engineering</saml:AttributeValue><saml:AttributeValue>on-call</saml:AttributeValue></saml:Attribute>
</saml:AttributeStatement>
</saml:Assertion>
</samlp:Response>`;
  // POST binding: plain Base64 of the XML, wrapped at 76 characters as many IdPs do.
  return toB64(new TextEncoder().encode(xml)).replace(/(.{76})/g, '$1\n');
}
