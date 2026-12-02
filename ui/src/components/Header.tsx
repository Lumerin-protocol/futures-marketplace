import { Suspense } from "react";
import { styled } from "next-yak";
import { Link, useLocation, useNavigate } from "react-router";
import { tokens } from "../styles/tokens";
import { Skeleton } from "./Skeleton";
import { ArrowBackIcon, EmojiEventsOutlinedIcon, WorkOutlineIcon } from "./icons";
import { safeLazy } from "../utils/safeLazy";
import { PathName } from "../types/types";
import HpdxLogomark from "../images/icons/hpdx-logomark.svg?react";
import { Web3ProviderLazy } from "../Web3ProviderLazy";

const HeaderConnectLazy = safeLazy(() =>
  import("./HeaderConnect").then((module) => ({ default: module.HeaderConnect })),
);

const WhenConnectedLazy = safeLazy(() =>
  import("./WhenConnected").then((module) => ({ default: module.WhenConnected })),
);

/**
 * Pages outside the trading view. Each titles the header while open and is linked
 * from the others; a page that needs a wallet is linked only once one is connected.
 */
const SECTIONS = [
  { path: PathName.Portfolio, title: "Portfolio", Icon: WorkOutlineIcon, needsWallet: true },
  { path: PathName.Leaderboard, title: "Leaderboard", Icon: EmojiEventsOutlinedIcon, needsWallet: false },
] as const;

export const Header = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = SECTIONS.find((section) => section.path === location.pathname);

  const handleLogoClick = () => {
    navigate("/");
  };

  return (
    <StyledToolbar>
      <TitleWrapper>
        <Logo aria-label="HPDX" onClick={handleLogoClick} />
        <BrandName onClick={handleLogoClick}>
          {activeSection ? (
            <SectionTitle>{activeSection.title}</SectionTitle>
          ) : (
            <>
              <FullBrand>HashPower Derivatives Exchange</FullBrand>
              <ShortBrand>HPDX</ShortBrand>
            </>
          )}
        </BrandName>
      </TitleWrapper>
      <Nav>
        {activeSection && (
          <BackButton to={PathName.Landing} aria-label="Back to Trading">
            <ArrowBackIcon fontSize="small" />
            Back
          </BackButton>
        )}
        {SECTIONS.filter((section) => section !== activeSection).map(({ path, title, Icon, needsWallet }) => {
          const link = (
            <NavLink key={path} to={path} aria-label={title}>
              <NavIcon>
                <Icon fontSize="small" />
              </NavIcon>
              <NavLabel>{title}</NavLabel>
            </NavLink>
          );
          if (!needsWallet) return link;
          return (
            <Suspense key={path} fallback={null}>
              <Web3ProviderLazy>
                <WhenConnectedLazy>{link}</WhenConnectedLazy>
              </Web3ProviderLazy>
            </Suspense>
          );
        })}
      </Nav>
      {/* Local boundary so loading this chunk *and* the wagmi/appkit provider
          it needs only shows a small inline spinner here, instead of
          bubbling up and blanking the whole page like it did when nothing
          caught it locally. Web3ProviderLazy is mounted fresh at this one
          spot — see its comment for why that's safe/cheap. */}
      <Suspense fallback={<ConnectSlotSkeleton />}>
        <Web3ProviderLazy>
          <HeaderConnectLazy />
        </Web3ProviderLazy>
      </Suspense>
    </StyledToolbar>
  );
};

const ConnectSlotSkeleton = () => (
  <ConnectSlotSkeletonWrapper>
    <Skeleton width={140} height={48} />
  </ConnectSlotSkeletonWrapper>
);

const ConnectSlotSkeletonWrapper = styled.div`
  display: flex;
  align-items: center;
`;

const StyledToolbar = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1.5rem;
  padding: 0;
  min-height: 64px;
`;

const Nav = styled.nav`
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin-left: auto;
`;

const BackButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  height: 48px;
  border-radius: ${tokens.radius.md};
  padding: 0 1rem;
  font-family: "Inter", sans-serif;
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
  color: ${tokens.text.onDark};
  background: none;
  border: 1px solid ${tokens.border.muted05};
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 150ms ease, border-color 150ms ease;

  &:hover {
    background: ${tokens.overlay.white08};
    border-color: ${tokens.text.secondary};
  }
`;

const SectionTitle = styled.span`
  @media (max-width: 768px) {
    display: none;
  }
`;

const NavLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  font-family: "Inter", sans-serif;
  font-size: 0.95rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  text-decoration: none;
  color: ${tokens.text.secondary};
  padding: 0.4rem 0;
  border-bottom: 2px solid transparent;
  transition: color 0.15s ease;

  &:hover {
    color: ${tokens.text.onDark};
  }
`;

const NavLabel = styled.span`
  @media (max-width: 768px) {
    display: none;
  }
`;

const NavIcon = styled.span`
  display: none;
  align-items: center;
  justify-content: center;

  @media (max-width: 768px) {
    display: inline-flex;
  }
`;

const TitleWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
`;

const Logo = styled(HpdxLogomark)`
  display: block;
  flex-shrink: 0;
  height: 46px;
  width: 46px;
  cursor: pointer;

  @media (max-width: 768px) {
    height: 36px;
    width: 36px;
  }
`;

const BrandName = styled.span`
  color: ${tokens.text.onDark};
  font-weight: 700;
  font-family: "Inter", sans-serif;
  font-size: 1.6rem;
  letter-spacing: 0.04em;
  cursor: pointer;
  white-space: nowrap;

  @media (max-width: 768px) {
    font-size: 1.25rem;
  }
`;

// The full brand name is the only elastic item in the header row, so it is
// swapped for the abbreviation well before the mobile breakpoint — otherwise it
// squeezes the nav and connect controls on narrow desktop windows.
const BRAND_ABBREVIATION_QUERY = "(max-width: 1140px)";

const FullBrand = styled.span`
  @media ${BRAND_ABBREVIATION_QUERY} {
    display: none;
  }
`;

const ShortBrand = styled.span`
  display: none;

  @media ${BRAND_ABBREVIATION_QUERY} {
    display: inline;
  }
`;
