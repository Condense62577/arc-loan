// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
contract ArcLoan {
    enum Status { Requested, Funded, Repaid, Defaulted, Cancelled }
    struct Loan { address borrower; address lender; uint256 principal; uint256 interestBps; uint256 dueDate; string purpose; Status status; uint256 fundedAt; uint256 createdAt; }
    Loan[] public loans;
    mapping(address => uint256[]) public borrowed;
    mapping(address => uint256[]) public lent;
    event LoanRequested(uint256 indexed id, address borrower, uint256 principal, uint256 interestBps);
    event LoanFunded(uint256 indexed id, address lender);
    event LoanRepaid(uint256 indexed id, uint256 total);
    function request(uint256 principal, uint256 interestBps, uint256 durationDays, string calldata purpose) external {
        require(principal > 0 && interestBps <= 10000, "Invalid");
        uint256 id = loans.length;
        loans.push(Loan(msg.sender, address(0), principal, interestBps, block.timestamp + durationDays*1 days, purpose, Status.Requested, 0, block.timestamp));
        borrowed[msg.sender].push(id);
        emit LoanRequested(id, msg.sender, principal, interestBps);
    }
    function fund(uint256 id) external payable {
        Loan storage l = loans[id];
        require(l.status == Status.Requested, "Not open");
        require(msg.value == l.principal, "Wrong amount");
        require(msg.sender != l.borrower, "Cannot self-fund");
        l.lender = msg.sender; l.status = Status.Funded; l.fundedAt = block.timestamp;
        lent[msg.sender].push(id);
        (bool ok,) = payable(l.borrower).call{value: l.principal}(""); require(ok,"fail");
        emit LoanFunded(id, msg.sender);
    }
    function repayment(uint256 id) public view returns (uint256) {
        Loan memory l = loans[id];
        return l.principal + (l.principal * l.interestBps / 10000);
    }
    function repay(uint256 id) external payable {
        Loan storage l = loans[id];
        require(l.status == Status.Funded && msg.sender == l.borrower, "Cannot repay");
        uint256 total = repayment(id);
        require(msg.value == total, "Wrong repayment");
        l.status = Status.Repaid;
        (bool ok,) = payable(l.lender).call{value: total}(""); require(ok,"fail");
        emit LoanRepaid(id, total);
    }
    function cancel(uint256 id) external {
        Loan storage l = loans[id];
        require(msg.sender == l.borrower && l.status == Status.Requested, "Cannot cancel");
        l.status = Status.Cancelled;
    }
    function getLoan(uint256 id) external view returns (Loan memory) { return loans[id]; }
    function getBorrowed(address u) external view returns (uint256[] memory) { return borrowed[u]; }
    function getLent(address u) external view returns (uint256[] memory) { return lent[u]; }
    function totalLoans() external view returns (uint256) { return loans.length; }
}