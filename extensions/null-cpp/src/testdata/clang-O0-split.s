	.text
	.intel_syntax noprefix
	.file	"main.cpp"
	.globl	_Z4picki                        # -- Begin function _Z4picki
	.p2align	4, 0x90
	.type	_Z4picki,@function
_Z4picki:                               # @_Z4picki
.Lfunc_begin0:
	.file	0 "/mnt/c/proj/build-wslclang" "/mnt/c/proj/src/main.cpp" md5 0xa1131ab1d820ea5fdda632297781dbf3
	.file	1 "/mnt/c/proj" "src/main.cpp" md5 0xa1131ab1d820ea5fdda632297781dbf3
	.loc	1 9 0                           # src/main.cpp:9:0
	.cfi_startproc
# %bb.0:
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset rbp, -16
	mov	rbp, rsp
	.cfi_def_cfa_register rbp
	sub	rsp, 16
	mov	dword ptr [rbp - 8], edi
.Ltmp0:
	.loc	1 10 13 prologue_end            # src/main.cpp:10:13
	mov	eax, dword ptr [rbp - 8]
                                        # kill: def $rax killed $eax
	mov	qword ptr [rbp - 16], rax       # 8-byte Spill
	sub	rax, 4
	.loc	1 10 5 is_stmt 0                # src/main.cpp:10:5
	ja	.LBB0_6
# %bb.8:
	.loc	1 0 5                           # src/main.cpp:0:5
	mov	rax, qword ptr [rbp - 16]       # 8-byte Reload
	lea	rcx, [rip + .LJTI0_0]
	.loc	1 10 5                          # src/main.cpp:10:5
	movsxd	rax, dword ptr [rcx + 4*rax]
	add	rax, rcx
	jmp	rax
.LBB0_1:
	.loc	1 11 13 is_stmt 1               # src/main.cpp:11:13
	mov	dword ptr [rbp - 4], 11
	jmp	.LBB0_7
.LBB0_2:
	.loc	1 12 13                         # src/main.cpp:12:13
	mov	dword ptr [rbp - 4], 23
	jmp	.LBB0_7
.LBB0_3:
	.loc	1 13 13                         # src/main.cpp:13:13
	mov	dword ptr [rbp - 4], 37
	jmp	.LBB0_7
.LBB0_4:
	.loc	1 14 13                         # src/main.cpp:14:13
	mov	dword ptr [rbp - 4], 41
	jmp	.LBB0_7
.LBB0_5:
	.loc	1 15 13                         # src/main.cpp:15:13
	mov	dword ptr [rbp - 4], 53
	jmp	.LBB0_7
.LBB0_6:
	.loc	1 16 27                         # src/main.cpp:16:27
	mov	edi, dword ptr [rbp - 8]
	.loc	1 16 21 is_stmt 0               # src/main.cpp:16:21
	call	_Z5twicei
	.loc	1 16 14                         # src/main.cpp:16:14
	mov	dword ptr [rbp - 4], eax
.LBB0_7:
	.loc	1 18 1 is_stmt 1                # src/main.cpp:18:1
	mov	eax, dword ptr [rbp - 4]
	.loc	1 18 1 epilogue_begin is_stmt 0 # src/main.cpp:18:1
	add	rsp, 16
	pop	rbp
	.cfi_def_cfa rsp, 8
	ret
.Ltmp1:
.Lfunc_end0:
	.size	_Z4picki, .Lfunc_end0-_Z4picki
	.cfi_endproc
	.section	.rodata,"a",@progbits
	.p2align	2, 0x0
.LJTI0_0:
	.long	.LBB0_1-.LJTI0_0
	.long	.LBB0_2-.LJTI0_0
	.long	.LBB0_3-.LJTI0_0
	.long	.LBB0_4-.LJTI0_0
	.long	.LBB0_5-.LJTI0_0
                                        # -- End function
	.section	.text._Z5twicei,"axG",@progbits,_Z5twicei,comdat
	.weak	_Z5twicei                       # -- Begin function _Z5twicei
	.p2align	4, 0x90
	.type	_Z5twicei,@function
_Z5twicei:                              # @_Z5twicei
.Lfunc_begin1:
	.file	2 "/mnt/c/proj" "src/util.h" md5 0x901a57354aa80ec5b79a67fd01d0b91e
	.loc	2 1 0 is_stmt 1                 # src/util.h:1:0
	.cfi_startproc
# %bb.0:
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset rbp, -16
	mov	rbp, rsp
	.cfi_def_cfa_register rbp
	mov	dword ptr [rbp - 4], edi
.Ltmp2:
	.loc	2 2 12 prologue_end             # src/util.h:2:12
	mov	eax, dword ptr [rbp - 4]
	.loc	2 2 14 is_stmt 0                # src/util.h:2:14
	add	eax, dword ptr [rbp - 4]
	.loc	2 2 5 epilogue_begin            # src/util.h:2:5
	pop	rbp
	.cfi_def_cfa rsp, 8
	ret
.Ltmp3:
.Lfunc_end1:
	.size	_Z5twicei, .Lfunc_end1-_Z5twicei
	.cfi_endproc
                                        # -- End function
	.text
	.globl	main                            # -- Begin function main
	.p2align	4, 0x90
	.type	main,@function
main:                                   # @main
.Lfunc_begin2:
	.loc	1 20 0 is_stmt 1                # src/main.cpp:20:0
	.cfi_startproc
# %bb.0:
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset rbp, -16
	mov	rbp, rsp
	.cfi_def_cfa_register rbp
	sub	rsp, 32
	mov	dword ptr [rbp - 4], 0
	mov	dword ptr [rbp - 8], edi
	mov	qword ptr [rbp - 16], rsi
.Ltmp4:
	.loc	1 21 9 prologue_end             # src/main.cpp:21:9
	mov	dword ptr [rbp - 20], 0
	.loc	1 22 14                         # src/main.cpp:22:14
	mov	dword ptr [rbp - 24], 0
.LBB2_1:                                # =>This Inner Loop Header: Depth=1
	.loc	1 22 21 is_stmt 0               # src/main.cpp:22:21
	mov	eax, dword ptr [rbp - 24]
	.loc	1 22 23                         # src/main.cpp:22:23
	cmp	eax, dword ptr [rbp - 8]
	.loc	1 22 5                          # src/main.cpp:22:5
	jge	.LBB2_4
# %bb.2:                                #   in Loop: Header=BB2_1 Depth=1
	.loc	1 23 25 is_stmt 1               # src/main.cpp:23:25
	mov	edi, dword ptr [rbp - 24]
	.loc	1 23 18 is_stmt 0               # src/main.cpp:23:18
	call	_Z6squareIiET_S0_
	mov	dword ptr [rbp - 28], eax       # 4-byte Spill
	.loc	1 23 35                         # src/main.cpp:23:35
	mov	edi, dword ptr [rbp - 24]
	.loc	1 23 30                         # src/main.cpp:23:30
	call	_Z4picki
	mov	ecx, eax
	mov	eax, dword ptr [rbp - 28]       # 4-byte Reload
	.loc	1 23 28                         # src/main.cpp:23:28
	add	eax, ecx
	.loc	1 23 15                         # src/main.cpp:23:15
	add	eax, dword ptr [rbp - 20]
	mov	dword ptr [rbp - 20], eax
# %bb.3:                                #   in Loop: Header=BB2_1 Depth=1
	.loc	1 22 31 is_stmt 1               # src/main.cpp:22:31
	mov	eax, dword ptr [rbp - 24]
	add	eax, 1
	mov	dword ptr [rbp - 24], eax
	.loc	1 22 5 is_stmt 0                # src/main.cpp:22:5
	jmp	.LBB2_1
.LBB2_4:
	.loc	1 25 25 is_stmt 1               # src/main.cpp:25:25
	mov	esi, dword ptr [rbp - 20]
	.loc	1 25 5 is_stmt 0                # src/main.cpp:25:5
	lea	rdi, [rip + .L.str]
	mov	al, 0
	call	printf@PLT
	.loc	1 26 12 is_stmt 1               # src/main.cpp:26:12
	mov	eax, dword ptr [rbp - 20]
	.loc	1 26 5 epilogue_begin is_stmt 0 # src/main.cpp:26:5
	add	rsp, 32
	pop	rbp
	.cfi_def_cfa rsp, 8
	ret
.Ltmp5:
.Lfunc_end2:
	.size	main, .Lfunc_end2-main
	.cfi_endproc
                                        # -- End function
	.section	.text._Z6squareIiET_S0_,"axG",@progbits,_Z6squareIiET_S0_,comdat
	.weak	_Z6squareIiET_S0_               # -- Begin function _Z6squareIiET_S0_
	.p2align	4, 0x90
	.type	_Z6squareIiET_S0_,@function
_Z6squareIiET_S0_:                      # @_Z6squareIiET_S0_
.Lfunc_begin3:
	.loc	1 5 0 is_stmt 1                 # src/main.cpp:5:0
	.cfi_startproc
# %bb.0:
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset rbp, -16
	mov	rbp, rsp
	.cfi_def_cfa_register rbp
	mov	dword ptr [rbp - 4], edi
.Ltmp6:
	.loc	1 6 12 prologue_end             # src/main.cpp:6:12
	mov	eax, dword ptr [rbp - 4]
	.loc	1 6 14 is_stmt 0                # src/main.cpp:6:14
	imul	eax, dword ptr [rbp - 4]
	.loc	1 6 5 epilogue_begin            # src/main.cpp:6:5
	pop	rbp
	.cfi_def_cfa rsp, 8
	ret
.Ltmp7:
.Lfunc_end3:
	.size	_Z6squareIiET_S0_, .Lfunc_end3-_Z6squareIiET_S0_
	.cfi_endproc
                                        # -- End function
	.type	.L.str,@object                  # @.str
	.section	.rodata.str1.1,"aMS",@progbits,1
.L.str:
	.asciz	"%d\n"
	.size	.L.str, 4

