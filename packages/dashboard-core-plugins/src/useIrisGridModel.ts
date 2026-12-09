import { type dh } from '@deephaven/jsapi-types';
import { useApi } from '@deephaven/jsapi-bootstrap';
import {
  IrisGridModel,
  IrisGridModelFactory,
  type IrisGridModelTransform,
} from '@deephaven/iris-grid';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type IrisGridModelFetch = () => Promise<dh.Table>;

export type IrisGridModelFetchErrorResult = {
  error: NonNullable<unknown>;
  status: 'error';
};

export type IrisGridModelFetchLoadingResult = {
  status: 'loading';
};

export type IrisGridModelFetchSuccessResult = {
  status: 'success';
  model: IrisGridModel;
};

export type IrisGridModelFetchResult = (
  | IrisGridModelFetchErrorResult
  | IrisGridModelFetchLoadingResult
  | IrisGridModelFetchSuccessResult
) & {
  reload: () => void;
};

/** Pass in a table `fetch` function, will load the model and handle any errors */
export function useIrisGridModel(
  fetch: IrisGridModelFetch,
  transformModel?: IrisGridModelTransform
): IrisGridModelFetchResult {
  const dh = useApi();
  const [model, setModel] = useState<IrisGridModel>();
  const [error, setError] = useState<unknown>();
  const [isLoading, setIsLoading] = useState(true);

  // Incremented on every load and on unmount, so a load that settles after
  // being superseded knows to close its model instead of using it.
  const loadIdRef = useRef(0);

  const makeModel = useCallback(async () => {
    const table = await fetch();
    let newModel: IrisGridModel;
    try {
      newModel = await IrisGridModelFactory.makeModel(dh, table);
    } catch (e) {
      table.close();
      throw e;
    }
    if (transformModel == null) {
      return newModel;
    }
    try {
      const transformedModel = await transformModel(newModel);
      return transformedModel;
    } catch (e) {
      // The host owns the base model's lifecycle; if the transform rejects it
      // never returns a model for us to close, so close the base model here to
      // avoid leaking it.
      newModel.close();
      throw e;
    }
  }, [dh, fetch, transformModel]);

  const loadModel = useCallback(async () => {
    loadIdRef.current += 1;
    const loadId = loadIdRef.current;
    setIsLoading(true);
    setError(undefined);
    try {
      const newModel = await makeModel();
      if (loadId !== loadIdRef.current) {
        newModel.close();
        return;
      }
      setModel(newModel);
    } catch (e) {
      if (loadId !== loadIdRef.current) {
        return;
      }
      setError(e);
    }
    setIsLoading(false);
  }, [makeModel]);

  useEffect(() => {
    loadModel();
    return () => {
      loadIdRef.current += 1;
    };
  }, [loadModel]);

  useEffect(
    function manageModel() {
      if (!model) {
        return;
      }

      let isDisconnected = false;

      // If the table inside a widget is disconnected, then don't bother trying to listen to reconnect, just close it and show a message
      // Widget closes the table already when it is disconnected, so no need to close it again
      function handleDisconnect() {
        isDisconnected = true;
        setError(new Error('Table disconnected'));
        setModel(undefined);
        setIsLoading(false);
      }

      model.addEventListener(IrisGridModel.EVENT.DISCONNECT, handleDisconnect);

      return () => {
        model.removeEventListener(
          IrisGridModel.EVENT.DISCONNECT,
          handleDisconnect
        );
        // This hook owns the model: close it when it is replaced or the hook
        // unmounts so its table's server export is released.
        if (!isDisconnected) {
          model.close();
        }
      };
    },
    [model]
  );

  const result: IrisGridModelFetchResult = useMemo(() => {
    if (isLoading) {
      return { reload: loadModel, status: 'loading' };
    }
    if (error != null) {
      return { error, reload: loadModel, status: 'error' };
    }
    if (model != null) {
      return { model, reload: loadModel, status: 'success' };
    }
    throw new Error('Invalid state');
  }, [error, isLoading, loadModel, model]);

  return result;
}
