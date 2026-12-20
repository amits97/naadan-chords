import { Table } from "react-bootstrap";
import styled, { css } from "styled-components";

// Helper for adding scroll shadow gradient background
const scrollShadowBackground = (mainColor, percent = "20%") => css`
  background:
    linear-gradient(to right, ${mainColor} ${percent}, rgba(46, 46, 46, 0)),
    linear-gradient(to left, ${mainColor} ${percent}, rgba(46, 46, 46, 0)),
    radial-gradient(
      farthest-side at left center,
      rgba(0, 0, 0, 0.35),
      transparent
    ),
    radial-gradient(
      farthest-side at right center,
      rgba(0, 0, 0, 0.35),
      transparent
    );
  background-repeat: no-repeat;
  background-size:
    30px 100%,
    30px 100%,
    10px 100%,
    10px 100%;
  background-position:
    left center,
    right center,
    left center,
    right center;
  background-attachment: local, local, scroll, scroll;
`;

export const TitleContainer = styled.div`
  overflow: auto;
  padding: 0 15px 3px 15px;
  border-bottom: 1px solid
    ${({ theme, borderBottom }) =>
      borderBottom ? theme.border : "transparent"};

  a.random-post {
    color: ${({ theme }) => theme.linkPrimary};

    &:hover {
      color: ${({ theme }) => theme.linkPrimaryHover};
    }
  }
`;

export const PostListH6 = styled.h6`
  color: ${({ theme }) => theme.secondaryText};
  margin-top: 0;
  float: left;
`;

export const PostItemContainer = styled.div`
  transition: all 0.5s;
  padding: 12.5px 15px;
  background: ${({ alternate, theme }) =>
    alternate ? theme.backgroundLight : "none"};
  border-radius: 15px;

  &:hover {
    background: ${({ theme }) => theme.backgroundHighlight};
  }

  &.no-hover {
    cursor: initial;
    transition: none;
  }

  &.no-hover:hover {
    background: inherit !important;
  }

  a:hover {
    text-decoration: none;
  }

  h5 {
    margin-bottom: 0.25rem;
    margin-top: 0;
    width: fit-content;

    &:hover {
      text-decoration: underline;
    }
  }

  &.loading {
    h5 {
      width: auto;
    }
  }

  small {
    color: ${({ theme }) => theme.secondaryText};
    font-size: 80%;
  }

  small.post-item-meta {
    display: inline-block;
    width: 100%;
    line-height: 1.65;
  }

  small span.separator {
    margin: 0 2.5px;
  }

  /* Extra small devices (portrait phones, less than 576px) */
  @media (max-width: 575.98px) {
    small span.separator {
      display: inline-block;
      margin: 0 5px;
    }

    small .post-rating.post-list span.separator {
      display: none;
    }
  }
`;

export const SidebarWidgetContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  background: ${({ theme }) => theme.backgroundLight};
  padding: 0 15px;
  border-radius: 15px;

  .nav-tabs .nav-link.active {
    background: ${({ theme }) => theme.backgroundLight};
  }
`;

export const SidebarAdContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  padding: 15px;
  border-radius: 15px;
  display: flex;
  justify-content: center;
  align-items: center;
  min-width: 300px;

  &:has(ins[data-ad-status="unfilled"]),
  &:has(ins[style*="display: none"]),
  &:has(ins[style*="display:none"]) {
    display: none !important;
  }

  /* Large devices (desktops, 992px and up) */
  @media (min-width: 992px) {
    border: none;
    padding: 0;
    border-radius: 0;
  }

  /* Extra large devices (large desktops, 1200px and up) */
  @media (min-width: 1200px) {
    border: 1px solid ${({ theme }) => theme.border};
    padding: 15px;
    border-radius: 15px;
  }

  /* Tiny devices (mobiles, less than 475px) */
  @media (max-width: 475px) {
    border: none;
    padding: 0;
    border-radius: 0;
  }
`;

export const SidebarMockAd = styled.div`
  width: 300px;
  min-width: 300px;
  height: 250px;
  background: ${({ theme }) => theme.backgroundHighlight};
  color: ${({ theme }) => theme.secondaryText};
  display: flex;
  justify-content: center;
  align-items: center;
`;

export const TopMockAd = styled.div`
  height: 90px;
  background: ${({ theme }) => theme.backgroundHighlight};
  display: flex;
  justify-content: center;
  align-items: center;
  color: ${({ theme }) => theme.secondaryText};
`;

export const InArticleMockAd = styled.div`
  height: 238px;
  background: ${({ theme }) => theme.backgroundHighlight};
  display: flex;
  justify-content: center;
  align-items: center;
  color: ${({ theme }) => theme.secondaryText};
`;

export const FooterMockAd = styled.div`
  width: 300px;
  min-width: 300px;
  height: 250px;
  background: ${({ theme }) => theme.backgroundLight};
  display: flex;
  justify-content: center;
  align-items: center;
  color: ${({ theme }) => theme.secondaryText};
`;


export const SidebarContainer = styled.div`
  z-index: 2;
  margin-top: -30px;
  transition: all 0.25s;
  height: 100%;
  background: ${({ theme }) => theme.body};

  h6 {
    color: ${({ theme }) => theme.secondaryText};
  }

  .top-posts a {
    color: ${({ theme }) => theme.text};
  }

  .top-posts ol li:before {
    color: ${({ theme }) => theme.secondaryText};
  }

  a h6 {
    color: ${({ theme }) => theme.linkMuted};
  }

  a.active h6 {
    color: ${({ theme }) => theme.text};
  }
`;

export const SidebarPillContainer = styled.div`
  height: 100%;

  .nav-pills {
    background: ${({ theme }) => theme.backgroundLight};
  }
`;

export const AdminTableContainer = styled.div`
  table {
    border: 1px solid ${({ theme }) => theme.border};
    border-radius: 8px;
    border-collapse: separate;
    border-spacing: 0;

    thead th {
      border-bottom: 0;
      border-top: 0;
    }

    td {
      border-top: 1px solid ${({ theme }) => theme.border};
    }
  }
`;

export const ContentContainer = styled.div`
  h6 {
    color: ${({ theme }) => theme.secondaryHeading};
  }

  .post small {
    color: ${({ theme }) => theme.secondaryText};
  }
`;

export const ContentParserContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  padding: 3px 15px 15px;
  border-radius: 15px;

  .tabs {
    ${({ theme }) => scrollShadowBackground(theme.body, "20%")}
  }

  .nav-tabs {
    ${({ theme }) => scrollShadowBackground(theme.body, "20%")}
  }

  @media (max-width: 767.98px) {
    ${({ activeTab }) =>
      activeTab === "chords" &&
      `
      padding-bottom: 0;
      border-bottom: 0;
    `}
  }
`;

export const AuthenticatedContentContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  padding: 3px 15px 15px;
  border-radius: 15px;

  nav {
    font-family: "Poppins", "Helvetica Neue", sans-serif;
    margin-bottom: 20px;
  }

  .tabs {
    ${({ theme }) => scrollShadowBackground(theme.body, "20%")}
  }

  .nav-tabs {
    ${({ theme }) => scrollShadowBackground(theme.body, "20%")}
  }
`;

export const AuthenticatedTableContainer = styled.div`
  ${({ theme }) => scrollShadowBackground(theme.body, "20%")}
  overflow: scroll;
  scrollbar-width: none;

  table {
    margin-bottom: 0;
  }
`;

export const RatePostContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  padding: 15px;
  border-radius: 15px;
  margin-top: 30px;
  background: ${({ theme }) => theme.backgroundLight};

  h6 {
    margin-top: 5px;
  }
`;

export const ScaleInfoContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  background: ${({ theme }) => theme.backgroundLight};
  border-radius: 15px;

  p {
    font-size: 16px;
  }
`;

export const ChordControlsContainer = styled.div`
  .tray-saver {
    background: ${({ theme }) => theme.backgroundLight};
    border: 1px solid ${({ theme }) => theme.border};
    border-bottom: 0;
  }

  .btn-outline-light {
    border: 1px solid ${({ theme }) => theme.border};
    border-radius: 8px;
  }

  .btn.disabled {
    opacity: 0.4;
  }

  .controls-tray {
    background: ${({ theme }) => theme.backgroundLight};
    border: 1px solid ${({ theme }) => theme.border};
  }

  .tray-control {
    color: ${({ theme }) => theme.text};

    :hover {
      color: ${({ theme }) => theme.linkHover};
    }
  }

  @media (max-width: 575.98px) {
    .controls-container-holder {
      ${({ theme }) => scrollShadowBackground(theme.backgroundLight, "0%")}
    }
  }
`;

export const CommentsContainer = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  padding: 15px;
  border-radius: 15px;
  margin-top: 15px;

  h6 {
    margin-top: 5px;
  }
`;

export const CommentAuthorName = styled.small`
  &&& {
    color: ${({ theme }) => theme.link};
    padding-right: 4px;
  }
`;

export const LoginOptionGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
`;

export const LoginDividerText = styled.span`
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  margin-top: -24px;
  background: ${({ theme }) => theme.body};
  width: 40px;
  text-align: center;
`;

export const FlexChordsStrip = styled.a`
  &&& {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 1.25rem;
    padding: 8px 14px;
    border: 1px solid ${({ theme }) => theme.border};
    border-radius: 10px;
    background: ${({ theme }) => theme.backgroundLight};
    color: ${({ theme }) => theme.text};
    font-family: "Poppins", "Helvetica Neue", sans-serif;
    font-size: 0.92rem;
    text-decoration: none;
    transition: border-color 0.15s ease;

    &:hover {
      border-color: #ea580c;

      .flex-chords-strip-arrow {
        transform: translateX(3px);
      }
    }
  }

  img {
    border-radius: 5px;
    flex-shrink: 0;
  }

  strong {
    color: #ea580c;
  }

  .flex-chords-strip-arrow {
    margin-left: auto;
    color: #ea580c;
    font-weight: 600;
    transition: transform 0.15s ease;
  }
`;

export const FlexChordsCard = styled.div`
  border: 1px solid ${({ theme }) => theme.border};
  background: ${({ theme }) => theme.backgroundLight};
  border-radius: 15px;
  padding: 20px 22px;
  margin: 1.25rem 0 1.75rem 0;

  .flex-chords-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }

  .flex-chords-brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .flex-chords-logo {
    width: 32px;
    height: 32px;
    border-radius: 6px;
    flex-shrink: 0;
    display: block;
  }

  .flex-chords-brand-info {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.9rem;
    line-height: 1;
  }

  .flex-chords-brand-name {
    font-weight: 600;
    color: ${({ theme }) => theme.text};
  }

  .flex-chords-separator {
    color: ${({ theme }) => theme.textMuted};
  }

  .flex-chords-brand-tagline {
    color: ${({ theme }) => theme.secondaryText};
    font-size: 0.85rem;
  }

  .flex-chords-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: ${({ theme }) => theme.body};
    color: ${({ theme }) => theme.secondaryText};
    border: 1px solid ${({ theme }) => theme.border};
  }

  .flex-chords-content {
    margin-bottom: 16px;
  }

  .flex-chords-headline {
    font-size: 1.15rem;
    font-weight: 600;
    color: ${({ theme }) => theme.text};
    margin: 0 0 6px 0;
    line-height: 1.4;
  }

  .flex-chords-query {
    color: #ea580c;
    word-break: break-word;
  }

  .flex-chords-body {
    font-size: 0.92rem;
    line-height: 1.5;
    color: ${({ theme }) => theme.secondaryText};
    margin: 0;
    text-wrap: pretty;
  }

  .flex-chords-footer {
    display: flex;
    align-items: center;
  }

  .flex-chords-cta-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: #ea580c;
    color: #ffffff !important;
    font-size: 0.9rem;
    font-weight: 600;
    padding: 8px 18px;
    border-radius: 6px;
    text-decoration: none !important;
    transition: background-color 0.15s ease;
    cursor: pointer;

    &:hover {
      background: #c2410c;
      color: #ffffff !important;
      text-decoration: none !important;

      .flex-chords-arrow {
        transform: translateX(3px);
      }
    }
  }

  .flex-chords-arrow {
    display: inline-block;
    font-weight: 600;
    transition: transform 0.15s ease;
  }

  @media (max-width: 576px) {
    padding: 16px 14px;

    .flex-chords-headline {
      font-size: 1.05rem;
    }

    .flex-chords-body {
      font-size: 0.88rem;
    }

    .flex-chords-cta-btn {
      width: 100%;
      justify-content: center;
      padding: 9px 16px;
    }
  }
`;

export const ConnectedAccountCard = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 12px;
  padding: 12px 16px;
  border: 1px solid ${({ theme }) => theme.border};
  border-radius: 8px;
  background: ${({ theme }) => theme.backgroundLight};

  .account-details {
    flex: 1;
    min-width: 0;
  }

  .account-name {
    font-weight: 600;
  }

  .account-name svg {
    margin-left: 6px;
    color: #28a745;
  }

  .account-hint {
    font-size: 0.85rem;
    color: ${({ theme }) => theme.textMuted};
  }

  .btn {
    margin-top: 0;
    min-height: 0;
    padding: 0;
    color: ${({ theme }) => theme.textMuted};
  }

  .btn:hover:not(:disabled) {
    color: #dc3545;
  }
`;

export const EmptySearchTableWrapper = styled.div`
  table thead th {
    color: ${({ theme }) => theme.secondaryText};
    border-bottom: 1px solid ${({ theme }) => theme.border};
    border-top: none;
    font-size: 0.8rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .empty-search-muted {
    color: ${({ theme }) => theme.textMuted};
  }

  .empty-search-bar-active {
    fill: #ff9700;
  }

  .empty-search-bar-zero {
    fill: ${({ theme }) => theme.border};
  }
`;
