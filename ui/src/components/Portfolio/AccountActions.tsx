import { styled } from "next-yak";
import { useGetFutureBalance } from "../../hooks/data/useGetFutureBalance";
import { useFuturesPaymentTokenBalance } from "../../hooks/data/usePaymentTokenBalance";
import { useModal } from "../../hooks/useModal";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioAccount } from "../../lib/portfolio/model";
import { DepositForm } from "../Forms/DepositForm";
import { PrimaryButton } from "../Forms/FormButtons/Buttons.styled";
import { SendCollateralForm } from "../Forms/SendCollateralForm";
import { WithdrawalForm } from "../Forms/WithdrawalForm";
import { ModalItem } from "../Modal";

interface AccountActionsProps {
  address: `0x${string}`;
  account: Loadable<PortfolioAccount>;
}

/** The account panel's collateral actions, with the same forms and the same IM lock. */
export const AccountActions = ({ address, account }: AccountActionsProps) => {
  const depositModal = useModal();
  const withdrawalModal = useModal();
  const sendModal = useModal();
  // Same query keys as the trading page's reads, so these are cache hits.
  const vaultBalance = useGetFutureBalance(address);
  const walletBalance = useFuturesPaymentTokenBalance(address);

  const balanceQuery = {
    data: vaultBalance.data as bigint | undefined,
    isLoading: vaultBalance.isLoading,
    isSuccess: vaultBalance.isSuccess,
    refetch: vaultBalance.refetch,
  };
  const accountBalance = {
    data: walletBalance.data as bigint | undefined,
    isLoading: walletBalance.isLoading,
  };
  const lock = {
    lockedAmount: account.data?.initialMargin ?? null,
    isLoadingLockedAmount: account.isLoading,
    isLockedAmountError: account.isError,
    lockedTooltip: PORTFOLIO_HINTS.marginUsed,
  };

  const finish = (close: () => void) => () => {
    vaultBalance.refetch();
    close();
  };

  return (
    <>
      <Actions>
        <ActionButton onClick={depositModal.open}>Deposit</ActionButton>
        <ActionButton onClick={withdrawalModal.open}>Withdraw</ActionButton>
        <ActionButton onClick={sendModal.open}>Transfer</ActionButton>
      </Actions>

      <ModalItem open={depositModal.isOpen} setOpen={depositModal.setOpen}>
        <DepositForm closeForm={finish(depositModal.close)} accountBalance={accountBalance} />
      </ModalItem>
      <ModalItem open={withdrawalModal.isOpen} setOpen={withdrawalModal.setOpen}>
        <WithdrawalForm closeForm={finish(withdrawalModal.close)} balanceQuery={balanceQuery} {...lock} />
      </ModalItem>
      <ModalItem open={sendModal.isOpen} setOpen={sendModal.setOpen}>
        <SendCollateralForm closeForm={finish(sendModal.close)} balanceQuery={balanceQuery} {...lock} />
      </ModalItem>
    </>
  );
};

const Actions = styled.div`
  display: flex;
  gap: 0.5rem;
`;

const ActionButton = styled(PrimaryButton)`
  padding: 0.35rem 0.9rem;
  font-size: 0.8rem;
`;
