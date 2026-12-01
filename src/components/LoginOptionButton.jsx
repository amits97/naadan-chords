import React from "react";
import { Button } from "react-bootstrap";
import styled, { css } from "styled-components";

const inlineLayout = css`
  position: relative;
  margin-top: 12px;

  .option-icon {
    position: absolute;
    left: 16px;
  }
`;

const stackedLayout = css`
  flex-direction: column;
  gap: 6px;
  margin-top: 0;
  padding: 12px 4px;
  font-size: 0.85rem;
`;

const StyledButton = styled(Button)`
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  font-weight: 500;
  color: ${({ theme }) => theme.text};
  background: ${({ theme }) => theme.body};
  border: 1px solid ${({ theme }) => theme.border};

  &:hover,
  &:focus,
  &:active,
  &:not(:disabled):not(.disabled):active {
    color: ${({ theme }) => theme.text};
    background: ${({ theme }) => theme.backgroundLight};
    border-color: ${({ theme }) => theme.border};
  }

  .option-icon {
    display: flex;
  }

  ${({ $stacked }) => ($stacked ? stackedLayout : inlineLayout)}
`;

const LoginOptionButton = ({ icon, label, onClick, stacked = false }) => (
  <StyledButton
    variant="light"
    block={!stacked}
    $stacked={stacked}
    onClick={onClick}
  >
    <span className="option-icon">{icon}</span>
    {label}
  </StyledButton>
);

export default LoginOptionButton;
