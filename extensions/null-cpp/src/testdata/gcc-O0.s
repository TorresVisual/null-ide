	.file	"main.cpp"
	.intel_syntax noprefix
	.text
.Ltext0:
	.file 0 "/mnt/c/proj/build-gcc" "/mnt/c/proj/main.cpp"
	.section	.text._Z5twicei,"axG",@progbits,_Z5twicei,comdat
	.weak	_Z5twicei
	.type	_Z5twicei, @function
_Z5twicei:
.LFB2:
	.file 1 "/mnt/c/proj/util.h"
	.loc 1 1 25
	.cfi_startproc
	endbr64
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset 6, -16
	mov	rbp, rsp
	.cfi_def_cfa_register 6
	mov	DWORD PTR -4[rbp], edi
	.loc 1 2 16
	mov	eax, DWORD PTR -4[rbp]
	add	eax, eax
	.loc 1 3 1
	pop	rbp
	.cfi_def_cfa 7, 8
	ret
	.cfi_endproc
.LFE2:
	.size	_Z5twicei, .-_Z5twicei
	.text
	.globl	_Z4picki
	.type	_Z4picki, @function
_Z4picki:
.LFB4:
	.file 2 "/mnt/c/proj/main.cpp"
	.loc 2 9 17
	.cfi_startproc
	endbr64
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset 6, -16
	mov	rbp, rsp
	.cfi_def_cfa_register 6
	sub	rsp, 16
	mov	DWORD PTR -4[rbp], edi
	.loc 2 10 5
	cmp	DWORD PTR -4[rbp], 4
	ja	.L4
	mov	eax, DWORD PTR -4[rbp]
	lea	rdx, 0[0+rax*4]
	lea	rax, .L6[rip]
	mov	eax, DWORD PTR [rdx+rax]
	cdqe
	lea	rdx, .L6[rip]
	add	rax, rdx
	notrack jmp	rax
	.section	.rodata
	.align 4
	.align 4
.L6:
	.long	.L10-.L6
	.long	.L9-.L6
	.long	.L8-.L6
	.long	.L7-.L6
	.long	.L5-.L6
	.text
.L10:
	.loc 2 11 20
	mov	eax, 11
	jmp	.L11
.L9:
	.loc 2 12 20
	mov	eax, 23
	jmp	.L11
.L8:
	.loc 2 13 20
	mov	eax, 37
	jmp	.L11
.L7:
	.loc 2 14 20
	mov	eax, 41
	jmp	.L11
.L5:
	.loc 2 15 20
	mov	eax, 53
	jmp	.L11
.L4:
	.loc 2 16 26
	mov	eax, DWORD PTR -4[rbp]
	mov	edi, eax
	call	_Z5twicei
	.loc 2 16 28
	nop
.L11:
	.loc 2 18 1
	leave
	.cfi_def_cfa 7, 8
	ret
	.cfi_endproc
.LFE4:
	.size	_Z4picki, .-_Z4picki
	.section	.rodata
.LC0:
	.string	"%d\n"
	.text
	.globl	main
	.type	main, @function
main:
.LFB5:
	.loc 2 20 28
	.cfi_startproc
	endbr64
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset 6, -16
	mov	rbp, rsp
	.cfi_def_cfa_register 6
	push	rbx
	sub	rsp, 40
	.cfi_offset 3, -24
	mov	DWORD PTR -36[rbp], edi
	mov	QWORD PTR -48[rbp], rsi
	.loc 2 21 9
	mov	DWORD PTR -24[rbp], 0
.LBB2:
	.loc 2 22 14
	mov	DWORD PTR -20[rbp], 0
	.loc 2 22 5
	jmp	.L13
.L14:
	.loc 2 23 24
	mov	eax, DWORD PTR -20[rbp]
	mov	edi, eax
	call	_Z6squareIiET_S0_
	mov	ebx, eax
	.loc 2 23 34 discriminator 1
	mov	eax, DWORD PTR -20[rbp]
	mov	edi, eax
	call	_Z4picki
	.loc 2 23 28 discriminator 2
	add	eax, ebx
	.loc 2 23 15 discriminator 2
	add	DWORD PTR -24[rbp], eax
	.loc 2 22 5 discriminator 3
	add	DWORD PTR -20[rbp], 1
.L13:
	.loc 2 22 23 discriminator 1
	mov	eax, DWORD PTR -20[rbp]
	cmp	eax, DWORD PTR -36[rbp]
	jl	.L14
.LBE2:
	.loc 2 25 16
	mov	eax, DWORD PTR -24[rbp]
	mov	esi, eax
	lea	rax, .LC0[rip]
	mov	rdi, rax
	mov	eax, 0
	call	printf@PLT
	.loc 2 26 12
	mov	eax, DWORD PTR -24[rbp]
	.loc 2 27 1
	mov	rbx, QWORD PTR -8[rbp]
	leave
	.cfi_def_cfa 7, 8
	ret
	.cfi_endproc
.LFE5:
	.size	main, .-main
	.section	.text._Z6squareIiET_S0_,"axG",@progbits,_Z6squareIiET_S0_,comdat
	.weak	_Z6squareIiET_S0_
	.type	_Z6squareIiET_S0_, @function
_Z6squareIiET_S0_:
.LFB6:
	.loc 2 5 3
	.cfi_startproc
	endbr64
	push	rbp
	.cfi_def_cfa_offset 16
	.cfi_offset 6, -16
	mov	rbp, rsp
	.cfi_def_cfa_register 6
	mov	DWORD PTR -4[rbp], edi
	.loc 2 6 16
	mov	eax, DWORD PTR -4[rbp]
	imul	eax, eax
	.loc 2 7 1
	pop	rbp
	.cfi_def_cfa 7, 8
	ret
	.cfi_endproc
.LFE6:
	.size	_Z6squareIiET_S0_, .-_Z6squareIiET_S0_
	.text
.Letext0:
	.file 3 "/usr/include/stdio.h"
