const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const User = require("../models/User");
const Record = require("../models/Record");
const connect = require.resolve("../config/db");
require.cache[connect] = { exports: async () => {} };
let account;
User.findOne = async () => account;
User.create = async data => {
  account = { ...data, _id: "a".repeat(24), sessionVersion: 0,
    $inc(field, delta) { this[field] += delta; }, save: async () => {} };
};
User.findById = () => ({select: async () => account, then: resolve => resolve(account)});
const app = require("../server");
const { IncomingMessage, ServerResponse } = require("node:http");
const { Socket } = require("node:net");
function call(route, data, token, method = data ? "POST" : "GET") {
  // Dispatch through Express without binding a port or using a live database.
  return new Promise((resolve, reject) => {
    const req = new IncomingMessage(new Socket());
    const res = new ServerResponse(req);
    const payload = JSON.stringify(data ?? {});
    req.url = "/api/" + route;
    req.method = method;
    req.headers = { "content-type":"application/json", "content-length":String(Buffer.byteLength(payload)), authorization:"Bearer "+token };
    res.end = chunk => resolve({ status:res.statusCode, body:JSON.parse(chunk.toString()) });
    req.push(Buffer.from(payload));
    req.push(null);
    app(req, res, reject);
  });
}
test("signup, session revocation and assignment ownership", async () => {
  const password = "Example#75";
  const input = { name: "Student", email: "test@example.org", password, confirmPassword: password };
  assert.equal((await call("auth/signup", {...input, role:"admin"})).status,400);
  assert.equal((await call("auth/signup", {...input, email: {}})).status,400);
  assert.equal((await call("auth/signup", input)).status,201);
  assert.equal(account.role,"user");
  assert.notEqual(account.password,password);
  const {body:{token}} = await call("auth/login",input);
  assert.ok(token);
  assert.equal((await call("users",null,token)).status,403);
  let filter;
  Record.findOneAndUpdate = async query => { filter = query; return null; };
  const id = "b".repeat(24);
  assert.equal((await call("records/"+id+"/status",{status:"Solved"},token,"PUT")).status,404);
  assert.deepEqual(filter,{_id:id,assignedTo:account._id});
  const changed = await call("auth/change-password",{oldPassword:password,newPassword:"Another#65"},token,"PUT");
  assert.equal(changed.status,200);
  assert.equal((await call("users",null,token)).status,401);
  const fresh = changed.body.token;
  account.role = "admin";
  User.countDocuments = Record.countDocuments = async () => 1;
  assert.equal((await call("stats",null,fresh)).status,200);
  assert.equal((await call("users/"+account._id.toUpperCase(),null,fresh,"DELETE")).status,400);
  account.role = "user";
  assert.equal((await call("stats",null,fresh)).status,403);
  account = null;
  assert.equal((await call("stats",null,fresh)).status,401);
});
