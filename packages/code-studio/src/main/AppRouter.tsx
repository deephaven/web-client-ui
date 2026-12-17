import React, { type ReactElement } from 'react';
import {
  BrowserRouter as Router,
  Route,
  Redirect,
  Switch,
} from 'react-router-dom';
import AppInit from './AppInit';

const StyleGuideRoot = React.lazy(() => import('../styleguide/StyleGuideRoot'));

const TotalsLayoutMockup = React.lazy(
  () => import('../mockups/TotalsLayoutMockup')
);

const TotalsLayoutByVariant = React.lazy(
  () => import('../mockups/TotalsLayoutByVariant')
);

const baseURI = new URL(document.baseURI).pathname.replace(/\/$/, '');

function AppRouter(): ReactElement {
  return (
    <Router basename={baseURI}>
      <Switch>
        <Route exact path="/" component={AppInit} />
        <Route
          path={`/${import.meta.env.VITE_ROUTE_NOTEBOOKS}:notebookPath+`}
          component={AppInit}
        />
        <Route path="/styleguide" component={StyleGuideRoot} />
        <Route path="/dh-22218/by-variant" component={TotalsLayoutByVariant} />
        <Route path="/dh-22218" component={TotalsLayoutMockup} />
        <Redirect from="*" to="/" />
      </Switch>
    </Router>
  );
}

export default AppRouter;
