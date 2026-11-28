import { describe, expect, it, vi } from 'vitest';

import { CommitGraph } from '../../graph/commit-graph';
import { makeChange, makeMerge, makeRoot } from '../../testing/commits';
import {
  add,
  counterCodec,
  counterModel,
  multiply,
} from '../../testing/counter';
import { StateResolver } from '../state-resolver';

describe('StateResolver', () => {
  it('folds command deltas forward from the root state', () => {
    const graph = new CommitGraph();
    const root = makeRoot(10);
    const plusFive = makeChange(root.hash, [add(5)]);
    const timesTwoPlusOne = makeChange(plusFive.hash, [multiply(2), add(1)]);
    [root, plusFive, timesTwoPlusOne].forEach((c) => graph.add(c));

    const resolver = new StateResolver(graph, counterModel, counterCodec);

    expect(resolver.resolveState(root.hash)).toEqual({ value: 10 });
    expect(resolver.resolveState(plusFive.hash)).toEqual({ value: 15 });
    expect(resolver.resolveState(timesTwoPlusOne.hash)).toEqual({ value: 31 });
  });

  it('reuses states it has already resolved instead of replaying from the root', () => {
    const graph = new CommitGraph();
    const root = makeRoot(1);
    const a = makeChange(root.hash, [add(1)]);
    const b = makeChange(a.hash, [add(1)]);
    [root, a, b].forEach((c) => graph.add(c));
    const model = { apply: vi.fn(counterModel.apply) };
    const resolver = new StateResolver(graph, model, counterCodec);

    resolver.resolveState(a.hash);
    resolver.resolveState(a.hash);
    expect(model.apply).toHaveBeenCalledTimes(1);

    expect(resolver.resolveState(b.hash)).toEqual({ value: 3 });
    expect(model.apply).toHaveBeenCalledTimes(2);
  });

  it('computes a merge from its first parent and its own delta only', () => {
    const graph = new CommitGraph();
    const root = makeRoot(10);
    const ours = makeChange(root.hash, [add(5)]);
    const theirs = makeChange(root.hash, [multiply(2)], 'phone');
    const merge = makeMerge([ours.hash, theirs.hash], [multiply(2)]);
    [root, ours, theirs, merge].forEach((c) => graph.add(c));

    const resolver = new StateResolver(graph, counterModel, counterCodec);

    expect(resolver.resolveState(merge.hash)).toEqual({ value: 30 });
  });
});
