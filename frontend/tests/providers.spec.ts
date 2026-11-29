import { test, expect } from "@playwright/test";
import {
  downloadAuthorizedArchive,
  revisionEvidence,
  GitHubError,
} from "../src/lib/github-connection";
import { readState, saveState } from "../src/lib/oauth-state";
import { sanitizeReturnTo } from "../src/lib/auth";

test("GitHub revision import checks membership and binds check runs to the resolved SHA", async () => {
  const sha="a".repeat(40);
  const observed:string[]=[];
  const original=globalThis.fetch;
  globalThis.fetch=async (input,init)=>{
    const url=new URL(String(input));
    observed.push(url.pathname+url.search);
    expect(url.origin).toBe("https://api.github.com");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture");
    if(url.pathname==="/user/installations")return Response.json({installations:[{id:22,suspended_at:null}]});
    if(url.pathname==="/user/installations/22/repositories")return Response.json({repositories:[{id:4,full_name:"sample/repo",default_branch:"main"}]});
    if(url.pathname==="/repos/sample/repo/commits/main")return Response.json({sha});
    if(url.pathname===`/repos/sample/repo/commits/${sha}/check-runs`)return Response.json({
      total_count:2,check_runs:[{id:1,head_sha:sha,name:"CI",conclusion:"success"},{id:2,head_sha:"c".repeat(40),name:"Other"}]
    });
    throw Error("Unexpected provider request");
  };
  try{
    const result=await revisionEvidence("fixture",4,"");
    expect(result.commit).toBe(sha);
    expect(result.checks).toEqual([{id:1,name:"CI",outcome:"success"}]);
    await expect(revisionEvidence("fixture",9,"main")).rejects.toThrow(GitHubError);
    expect(observed.filter(p=>p.includes("/commits/"))).toHaveLength(2);
  } finally {globalThis.fetch=original;}
});

test("Authorized GitHub archive download validates redirects without leaking token", async () => {
  const sha = "b".repeat(40);
  const original = globalThis.fetch;
  let codeloadAuthHeader: string | null = "untouched";
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    const auth = new Headers(init?.headers).get("Authorization");
    if (url.origin === "https://api.github.com" && url.pathname === "/user/installations") {
      return Response.json({ installations: [{ id: 10, suspended_at: null }] });
    }
    if (url.origin === "https://api.github.com" && url.pathname === "/user/installations/10/repositories") {
      return Response.json({ repositories: [{ id: 7, full_name: "acme/private-app", default_branch: "main" }] });
    }
    if (url.origin === "https://api.github.com" && url.pathname === "/repos/acme/private-app/commits/main") {
      return Response.json({ sha });
    }
    if (url.origin === "https://api.github.com" && url.pathname === `/repos/acme/private-app/tarball/${sha}`) {
      return new Response(null, {
        status: 302,
        headers: { Location: `https://codeload.github.com/acme/private-app/legacy.tar.gz/${sha}` },
      });
    }
    if (url.origin === "https://codeload.github.com") {
      codeloadAuthHeader = auth;
      return new Response(new Uint8Array([31, 139, 8, 0]), { status: 200 });
    }
    throw Error(`Unexpected request to ${url.toString()}`);
  };
  try {
    const archive = await downloadAuthorizedArchive("secret-token", 7, "");
    expect(archive.repository).toBe("acme/private-app");
    expect(archive.commit).toBe(sha);
    expect(archive.bytes.length).toBe(4);
    expect(codeloadAuthHeader).toBeNull();
  } finally {
    globalThis.fetch = original;
  }
});

test("OAuth state rejects cookie modification and stale callbacks", () => {
  const previous=process.env.CAIRN_API_KEY;
  process.env.CAIRN_API_KEY="private-state-test";
  const clock=Date.now;
  try {
    const cookie=saveState("github","nonce","verifier","bound-session","/workspace/settings");
    expect(readState(cookie).binding).toBe("bound-session");
    expect(readState(cookie).returnTo).toBe("/workspace/settings");
    expect(sanitizeReturnTo("https://evil.example/steal")).toBe("/workspace");
    expect(sanitizeReturnTo("//evil.example")).toBe("/workspace");
    expect(sanitizeReturnTo("/sign-in?error=1")).toBe("/workspace");
    expect(sanitizeReturnTo("/workspace/audits/new")).toBe("/workspace/audits/new");
    expect(sanitizeReturnTo("/operator/investigations?status=completed")).toBe("/workspace/verifications?status=completed");
    expect(sanitizeReturnTo("/operator/sign-in")).toBe("/workspace");
    expect(sanitizeReturnTo("/workspaces")).toBe("/workspace");
    const [,signature]=cookie.split(".");
    const forged=Buffer.from(JSON.stringify({...readState(cookie),binding:null})).toString("base64url");
    expect(()=>readState(forged+"."+signature)).toThrow();
    Date.now=()=>clock()+601000;
    expect(()=>readState(cookie)).toThrow();
  } finally {
    Date.now=clock;
    if(previous===undefined)delete process.env.CAIRN_API_KEY;else process.env.CAIRN_API_KEY=previous;
  }
});
