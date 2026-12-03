import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { DONE_MARK, WAITING_MARK, WORKING_MARK } from "../mod/space-name.js";
import { spaceMarkRenames } from "../mod/space-marks.js";

const space = (name, named = true) => ({ id: "s1", name, named });
const agent = (status) => ({ space: "s1", status });
const renameFor = (name, agentList, issueStatus = "in-progress", { named = true, issueId = "#12" } = {}) =>
  spaceMarkRenames([space(name, named)], agentList, () => (issueId ? { issueId, status: issueStatus } : undefined))[0]
    ?.name;

describe("spaceMarkRenames", () => {
  test("marks a space working while its agent works", () => {
    assert.equal(renameFor(`${WAITING_MARK}   #12`, [agent("working")]), `${WORKING_MARK}   #12`);
  });

  for (const status of ["blocked", "done", "idle"]) {
    test(`marks a space waiting while its agent is ${status} and the issue is open`, () => {
      assert.equal(renameFor(`${WORKING_MARK}   #12`, [agent(status)]), `${WAITING_MARK}   #12`);
    });
  }

  test("marks a space waiting when one of its agents needs the person while another works", () => {
    assert.equal(renameFor("#12", [agent("working"), agent("blocked")]), `${WAITING_MARK}   #12`);
  });

  for (const status of ["done", "canceled"]) {
    test(`marks a space done once its issue is ${status}, even while its agent works`, () => {
      assert.equal(renameFor(`${WORKING_MARK}   #12`, [agent("working")], status), `${DONE_MARK}   #12`);
    });
  }

  test("overrides a mark set by `issues mark` that disagrees", () => {
    assert.equal(renameFor(`${DONE_MARK}   #12`, [agent("working")]), `${WORKING_MARK}   #12`);
  });

  test("leaves a space already carrying its mark", () => {
    assert.equal(renameFor(`${WORKING_MARK}   #12`, [agent("working")]), undefined);
  });

  test("leaves an open issue's space with no agent in it", () => {
    assert.equal(renameFor(`${WORKING_MARK}   #12`, []), undefined);
  });

  test("ignores agents in other spaces", () => {
    assert.equal(renameFor(`${WORKING_MARK}   #12`, [{ space: "s2", status: "idle" }]), undefined);
  });

  test("leaves a space named after no issue", () => {
    assert.equal(renameFor("notes", [agent("working")], null, { issueId: null }), undefined);
  });

  test("leaves a space nobody named", () => {
    assert.equal(renameFor("herdr-issues", [agent("working")], null, { named: false }), undefined);
  });
});
