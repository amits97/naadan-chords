import React, { Suspense, lazy } from "react";
import { Switch } from "react-router-dom";
import { faGuitar } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import AppliedRoute from "./components/AppliedRoute";
import AuthenticatedRoute from "./components/AuthenticatedRoute";
import UnauthenticatedRoute from "./components/UnauthenticatedRoute";
import { withPageView } from "./libs/analytics-lib";

const lazyPage = (load) =>
  lazy(() =>
    load().then(({ default: Page }) => ({ default: withPageView(Page) })),
  );

const Posts = lazy(() => import("./containers/Posts"));
const Login = lazyPage(() => import("./containers/Login"));
const ResetPassword = lazyPage(() => import("./containers/ResetPassword"));
const Signup = lazyPage(() => import("./containers/Signup"));
const Admin = lazyPage(() => import("./containers/admin/Admin"));
const NewPost = lazyPage(() => import("./containers/admin/NewPost"));
const Account = lazyPage(() => import("./containers/account/Account"));
const Request = lazyPage(() => import("./containers/Request"));
const Contributions = lazyPage(() =>
  import("./containers/contribute/Contributions")
);
const SubmitSong = lazyPage(() => import("./containers/contribute/SubmitSong"));
const NotFound = lazyPage(() => import("./containers/NotFound"));

const Routes = ({ childProps }) => {
  const postsRoute = (path, props = {}) => (
    <AppliedRoute
      path={path}
      exact
      component={Posts}
      props={{ pageKey: window.location.pathname, ...props, ...childProps }}
    />
  );

  return (
    <Suspense
      fallback={
        <div className="loader">
          <FontAwesomeIcon
            className="text-muted"
            size="2x"
            icon={faGuitar}
            beat
          />
        </div>
      }
    >
      <Switch>
        {postsRoute("/", { isHomePage: true })}
        {postsRoute("/page/:number", { isHomePage: true, isPageUrl: true })}
        {postsRoute("/random/", { isRandomPage: true })}
        {postsRoute("/category/:category", { isCategory: true })}
        {postsRoute("/category/:category/page/:number", {
          isCategory: true,
          isPageUrl: true,
        })}
        {postsRoute("/album/:album", { isAlbum: true })}
        {postsRoute("/album/:album/page/:number", {
          isAlbum: true,
          isPageUrl: true,
        })}
        {postsRoute("/author/:userName", { isUserPosts: true })}
        {postsRoute("/author/:userName/page/:number", {
          isUserPosts: true,
          isPageUrl: true,
        })}
        <UnauthenticatedRoute
          path="/login"
          exact
          component={Login}
          props={childProps}
        />
        <AppliedRoute
          path="/forgot-password"
          exact
          component={ResetPassword}
          props={childProps}
        />
        <UnauthenticatedRoute
          path="/signup"
          exact
          component={Signup}
          props={childProps}
        />
        <UnauthenticatedRoute
          path="/signup/verify"
          exact
          component={Signup}
          props={{ isVerify: true, ...childProps }}
        />
        <AuthenticatedRoute
          path="/admin"
          exact
          component={Admin}
          props={childProps}
        />
        <AuthenticatedRoute
          path="/admin/new-post"
          exact
          component={NewPost}
          props={childProps}
        />
        <AuthenticatedRoute
          path="/admin/edit-post/:id"
          exact
          component={NewPost}
          props={{ isEditMode: true, ...childProps }}
        />
        <AuthenticatedRoute
          path="/admin/edit-draft/:id"
          exact
          component={NewPost}
          props={{ isEditMode: true, isDraft: true, ...childProps }}
        />
        <AuthenticatedRoute
          path="/admin/review-post/:id"
          exact
          component={NewPost}
          props={{ isReviewMode: true, ...childProps }}
        />
        <AuthenticatedRoute
          path="/account"
          exact
          component={Account}
          props={{ ...childProps }}
        />
        <AppliedRoute
          path="/request"
          exact
          component={Request}
          props={{ ...childProps }}
        />
        <AuthenticatedRoute
          path="/contributions/"
          exact
          component={Contributions}
          props={childProps}
        />
        <AuthenticatedRoute
          path="/contributions/submit-song"
          exact
          component={SubmitSong}
          props={childProps}
        />
        <AuthenticatedRoute
          path="/contributions/edit-song/:id"
          exact
          component={SubmitSong}
          props={{ isEditMode: true, ...childProps }}
        />
        <AuthenticatedRoute
          path="/contributions/view-song/:id"
          exact
          component={SubmitSong}
          props={{ isViewMode: true, ...childProps }}
        />
        <AuthenticatedRoute
          path="/contributions/edit-draft/:id"
          exact
          component={SubmitSong}
          props={{ isEditMode: true, isDraft: true, ...childProps }}
        />
        {postsRoute("/:id")}
        <AppliedRoute component={NotFound} props={{ ...childProps }} />
      </Switch>
    </Suspense>
  );
};

export default Routes;
