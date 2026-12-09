import { IrisGridModel, IrisGridModelFactory } from '@deephaven/iris-grid';
import { type dh } from '@deephaven/jsapi-types';
import { TestUtils } from '@deephaven/test-utils';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
  type IrisGridModelFetchErrorResult,
  type IrisGridModelFetchSuccessResult,
  useIrisGridModel,
} from './useIrisGridModel';

const mockApi = TestUtils.createMockProxy<typeof dh>();
// Mock out the useApi hook to just return the API
jest.mock('@deephaven/jsapi-bootstrap', () => ({
  useApi: () => mockApi,
}));

const mockModel = TestUtils.createMockProxy<IrisGridModel>();
// Mock out the IrisGridModelFactory as well
jest.mock('@deephaven/iris-grid', () => ({
  ...jest.requireActual('@deephaven/iris-grid'),
  IrisGridModelFactory: {
    makeModel: jest.fn(() => mockModel),
  },
}));

it('should return loading status while fetching', () => {
  const fetch = jest.fn(
    () =>
      new Promise<dh.Table>(() => {
        // Do nothing
      })
  );
  const { result } = renderHook(() => useIrisGridModel(fetch));
  expect(result.current.status).toBe('loading');
});

it('should return error status on fetch error', async () => {
  const error = new Error('Test error');
  const fetch = jest.fn(() => Promise.reject(error));
  const { result } = renderHook(() => useIrisGridModel(fetch));
  await waitFor(() => expect(result.current.status).toBe('error'));
  expect((result.current as IrisGridModelFetchErrorResult).error).toBe(error);
});

it('should return success status on fetch success', async () => {
  const table = TestUtils.createMockProxy<dh.Table>();
  const fetch = jest.fn(() => Promise.resolve(table));
  const { result } = renderHook(() => useIrisGridModel(fetch));
  await waitFor(() => expect(result.current.status).toBe('success'));
  expect(
    (result.current as IrisGridModelFetchSuccessResult).model
  ).toBeDefined();
});

it('should reload the model on reload', async () => {
  const table = TestUtils.createMockProxy<dh.Table>();
  let fetchResolve;
  const fetch = jest.fn(
    () =>
      new Promise<dh.Table>(resolve => {
        fetchResolve = resolve;
      })
  );
  const { result } = renderHook(() => useIrisGridModel(fetch));
  expect(result.current.status).toBe('loading');
  fetchResolve(table);
  await waitFor(() => expect(result.current.status).toBe('success'));
  // Check that it will reload, transitioning to loading then to success again

  fetch.mockClear();
  fetch.mockReturnValue(
    new Promise(resolve => {
      fetchResolve = resolve;
    })
  );
  await act(async () => {
    result.current.reload();
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(result.current.status).toBe('loading');
  fetchResolve(table);
  await waitFor(() => expect(result.current.status).toBe('success'));
  expect(
    (result.current as IrisGridModelFetchSuccessResult).model
  ).toBeDefined();

  // Now check that it will handle a failure on reload, transitioning from loading to failure
  fetch.mockClear();

  let fetchReject;
  fetch.mockReturnValue(
    new Promise((resolve, reject) => {
      fetchReject = reject;
    })
  );
  await act(async () => {
    result.current.reload();
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(result.current.status).toBe('loading');
  const error = new Error('Test error');
  fetchReject(error);
  await waitFor(() => expect(result.current.status).toBe('error'));
  expect((result.current as IrisGridModelFetchErrorResult).error).toBe(error);

  // Check that it will reload again after an error
  fetch.mockClear();
  fetch.mockReturnValue(
    new Promise(resolve => {
      fetchResolve = resolve;
    })
  );
  await act(async () => {
    result.current.reload();
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(result.current.status).toBe('loading');
  fetchResolve(table);
  await waitFor(() => expect(result.current.status).toBe('success'));
  expect(
    (result.current as IrisGridModelFetchSuccessResult).model
  ).toBeDefined();
});

it('should return a memoized object for repeated calls', async () => {
  const table = TestUtils.createMockProxy<dh.Table>();
  const fetch = jest.fn(() => Promise.resolve(table));
  const { rerender, result } = renderHook(() => useIrisGridModel(fetch));
  await waitFor(() => expect(result.current.status).toBe('success'));
  const fetchResult = result.current;
  rerender(fetch);
  expect(result.current).toBe(fetchResult);
});

it('should apply transformModel to the built model', async () => {
  const table = TestUtils.createMockProxy<dh.Table>();
  const fetch = jest.fn(() => Promise.resolve(table));
  const transformedModel = TestUtils.createMockProxy<IrisGridModel>();
  const transformModel = jest.fn(() => transformedModel);
  const { result } = renderHook(() => useIrisGridModel(fetch, transformModel));
  await waitFor(() => expect(result.current.status).toBe('success'));
  expect(transformModel).toHaveBeenCalledWith(mockModel);
  expect((result.current as IrisGridModelFetchSuccessResult).model).toBe(
    transformedModel
  );
});

it('should close the base model if transformModel rejects', async () => {
  const table = TestUtils.createMockProxy<dh.Table>();
  const fetch = jest.fn(() => Promise.resolve(table));
  const error = new Error('Transform failed');
  const transformModel = jest.fn(() => Promise.reject(error));
  (mockModel.close as jest.Mock).mockClear();
  const { result } = renderHook(() => useIrisGridModel(fetch, transformModel));
  await waitFor(() => expect(result.current.status).toBe('error'));
  expect((result.current as IrisGridModelFetchErrorResult).error).toBe(error);
  expect(mockModel.close).toHaveBeenCalledTimes(1);
});

describe('model lifecycle', () => {
  const mockMakeModel = IrisGridModelFactory.makeModel as jest.Mock;

  function makeTable(): dh.Table {
    return TestUtils.createMockProxy<dh.Table>({ close: jest.fn() });
  }

  function makeModel(): IrisGridModel {
    return TestUtils.createMockProxy<IrisGridModel>({
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      close: jest.fn(),
    });
  }

  beforeEach(() => {
    mockMakeModel.mockClear();
  });

  afterEach(() => {
    mockMakeModel.mockImplementation(() => mockModel);
  });

  it('closes the model on unmount', async () => {
    const model = makeModel();
    mockMakeModel.mockResolvedValueOnce(model);
    const fetch = jest.fn(() => Promise.resolve(makeTable()));
    const { result, unmount } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(model.close).not.toHaveBeenCalled();
    unmount();
    expect(model.close).toHaveBeenCalledTimes(1);
  });

  it('closes the previous model on reload', async () => {
    const model1 = makeModel();
    const model2 = makeModel();
    mockMakeModel.mockResolvedValueOnce(model1).mockResolvedValueOnce(model2);
    const fetch = jest.fn(() => Promise.resolve(makeTable()));
    const { result, unmount } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(result.current.status).toBe('success'));
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() =>
      expect((result.current as IrisGridModelFetchSuccessResult).model).toBe(
        model2
      )
    );
    expect(model1.close).toHaveBeenCalledTimes(1);
    expect(model2.close).not.toHaveBeenCalled();
    unmount();
    expect(model2.close).toHaveBeenCalledTimes(1);
  });

  it('closes the previous model when fetch changes', async () => {
    const model1 = makeModel();
    const model2 = makeModel();
    mockMakeModel.mockResolvedValueOnce(model1).mockResolvedValueOnce(model2);
    const fetch1 = jest.fn(() => Promise.resolve(makeTable()));
    const fetch2 = jest.fn(() => Promise.resolve(makeTable()));
    const { result, rerender } = renderHook(
      ({ fetch }) => useIrisGridModel(fetch),
      { initialProps: { fetch: fetch1 } }
    );
    await waitFor(() => expect(result.current.status).toBe('success'));
    rerender({ fetch: fetch2 });
    await waitFor(() =>
      expect((result.current as IrisGridModelFetchSuccessResult).model).toBe(
        model2
      )
    );
    expect(model1.close).toHaveBeenCalledTimes(1);
    expect(model2.close).not.toHaveBeenCalled();
  });

  it('closes a model that resolves after unmount', async () => {
    const model = makeModel();
    let resolveModel: (m: IrisGridModel) => void = () => undefined;
    mockMakeModel.mockReturnValueOnce(
      new Promise<IrisGridModel>(resolve => {
        resolveModel = resolve;
      })
    );
    const fetch = jest.fn(() => Promise.resolve(makeTable()));
    const { unmount } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(mockMakeModel).toHaveBeenCalled());
    unmount();
    await act(async () => {
      resolveModel(model);
    });
    expect(model.close).toHaveBeenCalledTimes(1);
  });

  it('closes a model whose state update has not committed at unmount', async () => {
    const model = makeModel();
    let resolveModel: (m: IrisGridModel) => void = () => undefined;
    mockMakeModel.mockReturnValueOnce(
      new Promise<IrisGridModel>(resolve => {
        resolveModel = resolve;
      })
    );
    const fetch = jest.fn(() => Promise.resolve(makeTable()));
    const { unmount } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(mockMakeModel).toHaveBeenCalled());
    // Let the load resume and queue its state update without letting React
    // commit it, so the model never reaches the hook's effects.
    resolveModel(model);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(model.addEventListener).not.toHaveBeenCalled();
    unmount();
    expect(model.close).toHaveBeenCalledTimes(1);
  });

  it('closes a reloaded model that resolves after unmount', async () => {
    const model1 = makeModel();
    const model2 = makeModel();
    let resolveModel: (m: IrisGridModel) => void = () => undefined;
    mockMakeModel.mockResolvedValueOnce(model1).mockReturnValueOnce(
      new Promise<IrisGridModel>(resolve => {
        resolveModel = resolve;
      })
    );
    const fetch = jest.fn(() => Promise.resolve(makeTable()));
    const { result, unmount } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(result.current.status).toBe('success'));
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(mockMakeModel).toHaveBeenCalledTimes(2));
    unmount();
    expect(model1.close).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveModel(model2);
    });
    expect(model2.close).toHaveBeenCalledTimes(1);
  });

  it('closes the table if makeModel throws', async () => {
    const table = makeTable();
    const error = new Error('makeModel failed');
    mockMakeModel.mockRejectedValueOnce(error);
    const fetch = jest.fn(() => Promise.resolve(table));
    const { result } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect((result.current as IrisGridModelFetchErrorResult).error).toBe(error);
    expect(table.close).toHaveBeenCalledTimes(1);
  });

  it('does not close a disconnected model', async () => {
    const model = makeModel();
    mockMakeModel.mockResolvedValueOnce(model);
    const fetch = jest.fn(() => Promise.resolve(makeTable()));
    const { result, unmount } = renderHook(() => useIrisGridModel(fetch));
    await waitFor(() => expect(result.current.status).toBe('success'));
    const [, handleDisconnect] = (
      model.addEventListener as jest.Mock
    ).mock.calls.find(([type]) => type === IrisGridModel.EVENT.DISCONNECT);
    act(() => {
      handleDisconnect();
    });
    expect(result.current.status).toBe('error');
    unmount();
    expect(model.close).not.toHaveBeenCalled();
  });
});
